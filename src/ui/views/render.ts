/**
 * Shared rendering for the views. Everything is built with createElement and textContent through
 * the copied h() helper; no markup strings are parsed.
 */
import { h, table } from "../../lib/ui/dom.ts";
import { toCsv } from "../../engine/csv.ts";
import type { CellModel, CsvModel, FlagModel, Inline, Pair, TableModel, TileModel } from "../models/shared.ts";

export function inline(parts: CellModel): Node[] {
  if (typeof parts === "string") return [document.createTextNode(parts)];
  return parts.map((part: Inline) => {
    if (typeof part === "string") return document.createTextNode(part);
    if ("href" in part) return h("a", { href: part.href }, part.text);
    if ("strong" in part) return h("strong", {}, part.strong);
    return h("small", {}, part.small);
  });
}

function cellNode(cell: CellModel): string | Node {
  if (typeof cell === "string") return cell;
  const span = h("span", {});
  span.append(...inline(cell));
  return span;
}

export function renderTable(t: TableModel, wrapClass = ""): HTMLElement {
  const el = table(
    t.caption,
    t.head,
    t.rows.map((r) => ({ cells: r.cells.map(cellNode), class: r.class })),
    (t.foot ?? []).map((r) => ({ cells: r.cells.map(cellNode), class: r.class })),
    wrapClass,
  );
  const numeric = new Set(t.numeric ?? []);
  if (numeric.size > 0) {
    for (const tr of Array.from(el.querySelectorAll("tr"))) {
      Array.from(tr.children).forEach((cell, i) => {
        if (numeric.has(i)) cell.classList.add("num");
      });
    }
  }
  t.rows.forEach((r, i) => {
    if (r.id) el.querySelectorAll("tbody tr")[i]?.setAttribute("id", r.id);
  });
  return el;
}

export function renderTiles(tiles: TileModel[], extra: (tile: TileModel, index: number) => Node | null = () => null): HTMLElement {
  return h(
    "dl",
    { class: "tiles" },
    ...tiles.map((tile, i) =>
      h(
        "div",
        { class: "tile" },
        h("dt", {}, tile.label),
        h(
          "dd",
          {},
          h("span", { class: "tile-value" }, tile.value),
          h("span", { class: "tile-detail" }, tile.detail),
          h("span", { class: "tile-definition" }, tile.definition),
          tile.link ? h("a", { class: "tile-link", href: tile.link.href }, tile.link.text) : null,
          extra(tile, i),
        ),
      ),
    ),
  );
}

export function renderPairs(pairs: Pair[], className = "pairs"): HTMLElement {
  return h(
    "dl",
    { class: className },
    ...pairs.map((p) =>
      h("div", { class: "pair" }, h("dt", {}, p.label), h("dd", {}, h("span", { class: "pair-value" }, p.value), p.note ? h("span", { class: "pair-note" }, p.note) : null)),
    ),
  );
}

export function renderFlags(flags: FlagModel[], className = "flags"): HTMLElement {
  return h(
    "ul",
    { class: className },
    ...flags.map((f) => h("li", {}, h("a", { href: f.href }, f.title), h("span", {}, `: ${f.text}`))),
  );
}

export function section(title: string, id: string | null, ...children: (Node | null | false | undefined)[]): HTMLElement {
  return h("section", id ? { class: "block", id, "aria-labelledby": `${id}-title` } : { class: "block" }, h("h2", id ? { id: `${id}-title` } : {}, title), ...children);
}

export function para(text: CellModel, className = ""): HTMLElement {
  const p = h("p", className ? { class: className } : {});
  p.append(...inline(text));
  return p;
}

/** A button that saves a CSV through a Blob and an <a download> link. Nothing leaves the browser. */
export function csvButton(model: CsvModel, label = "Download CSV"): HTMLElement {
  return h(
    "button",
    {
      type: "button",
      class: "button",
      onclick: () => {
        const text = toCsv(model.head, model.rows, { bom: true });
        const url = URL.createObjectURL(new Blob([text], { type: "text/csv;charset=utf-8" }));
        const a = h("a", { href: url, download: model.filename });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      },
    },
    label,
  );
}

/** A table that can be swapped in for a chart, with a toggle button. */
export function chartWithTable(chart: Node, tableEl: HTMLElement, showLabel = "Show as a table", hideLabel = "Show as a chart"): HTMLElement {
  const holder = h("div", { class: "chart-holder" });
  const chartBox = h("div", { class: "chart-box" }, chart);
  tableEl.classList.add("chart-table");
  tableEl.hidden = true;
  const button = h("button", { type: "button", class: "button link-button no-print", "aria-expanded": "false" }, showLabel);
  button.addEventListener("click", () => {
    const showTable = tableEl.hidden;
    tableEl.hidden = !showTable;
    chartBox.hidden = showTable;
    button.textContent = showTable ? hideLabel : showLabel;
    button.setAttribute("aria-expanded", String(showTable));
  });
  holder.append(chartBox, tableEl, button);
  return holder;
}
