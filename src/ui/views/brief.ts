/**
 * The Brief: a white page-shaped sheet that is exactly what prints.
 */
import { h } from "../../lib/ui/dom.ts";
import type { BriefModel } from "../models/brief.ts";
import { waterfallChart } from "./charts.ts";
import { chartWithTable, para, renderFlags, renderPairs, renderTable, renderTiles } from "./render.ts";

export interface BriefActions {
  onMultiple: (value: number) => void;
}

function block(title: string, cls: string, ...children: (Node | null)[]): HTMLElement {
  return h("section", { class: `sheet-block ${cls}` }, h("h2", {}, title), ...children);
}

export function renderBrief(m: BriefModel, actions: BriefActions): HTMLElement {
  const multipleInput = h("input", {
    type: "number",
    id: "multiple-input",
    min: "0.5",
    max: "40",
    step: "0.5",
    value: String(m.multiple),
    inputmode: "decimal",
  });
  multipleInput.addEventListener("change", () => {
    const value = Number(multipleInput.value);
    if (Number.isFinite(value) && value > 0 && value <= 40) actions.onMultiple(value);
    else multipleInput.value = String(m.multiple);
  });
  const multipleBox = h(
    "div",
    { class: "multiple-box no-print" },
    h("label", { for: "multiple-input" }, "Your fund's multiple"),
    multipleInput,
    h("span", { class: "hint" }, "On screen only. The range comes from the Method page."),
  );

  const tiles = renderTiles(m.tiles, (_tile, i) => (i === 3 ? multipleBox : null));

  const chart = waterfallChart(m.bridge.bars, `${m.bridge.title}: ${m.bridge.bars.map((b) => `${b.label} ${b.exact}`).join(", ")}`, {
    width: 430,
    height: 236,
    labelChars: 11,
  });
  const bridgeList = h(
    "ol",
    { class: "bridge-list" },
    ...m.bridge.bars.map((b) => h("li", { class: b.kind === "total" ? "total" : "" }, h("span", {}, b.note ? `${b.label} (${b.note})` : b.label), h("span", { class: "num" }, b.short))),
  );

  const sheet = h(
    "article",
    { class: "sheet", "aria-label": "One-page brief" },
    h(
      "header",
      { class: "sheet-header" },
      h("div", { class: "sheet-title" }, h("h1", {}, m.header.company), h("p", {}, m.header.fund)),
      h(
        "ul",
        { class: "sheet-meta" },
        h("li", { class: "day" }, m.header.day),
        h("li", {}, m.header.close),
        h("li", {}, m.header.ltm),
        h("li", {}, m.header.fiscalYear),
      ),
    ),
    para(m.summary, "summary"),
    tiles,
    h(
      "div",
      { class: "sheet-row" },
      block(
        "Bridge",
        "bridge",
        chartWithTable(chart, renderTable(m.bridge.table)),
        bridgeList,
        para(m.bridge.knownIncreases, "fine"),
      ),
      block("Stages", "stages", para(m.stages.note, "rule-line"), renderTable(m.stages.table), para(m.stages.tracking, "fine")),
    ),
    h(
      "div",
      { class: "sheet-row" },
      block("Act next", "act-next", renderTable(m.actNext)),
      block(m.thisYear.title, "this-year", renderPairs(m.thisYear.rows, "pairs compact"), para(m.thisYear.note, "fine")),
    ),
    para(m.liveBy, "live-by"),
    h(
      "div",
      { class: "sheet-row" },
      block("Top three negotiations", "top-three", renderTable(m.negotiations)),
      block("Before exit", "before-exit", renderPairs(m.beforeExit, "pairs compact")),
    ),
    h(
      "div",
      { class: "sheet-row" },
      block("Below the line: never in EBITDA, never multiplied", "below-line", renderPairs(m.belowTheLine, "pairs compact")),
      block("Flags", "flags-block", m.flags.length ? renderFlags(m.flags) : para("No flags today.", "fine")),
    ),
    h("footer", { class: "sheet-foot" }, para(m.method.join(" "), "method"), para(m.closing, "closing")),
  );
  return h("div", { class: "brief-page" }, sheet);
}
