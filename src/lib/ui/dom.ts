/**
 * Copied from github.com/connorfray/sam-seat-calculator at commit 3ddb9e0be6cb6b1d21351206681b7feacfa7dd18, src/main.ts.
 * MIT License, Copyright (c) 2026 Connor Fray. h, table and stat only, now exported, with function bodies unchanged.
 */

export type Child = Node | string | number | null | false | undefined;
export type Attr = string | number | boolean | ((event: Event) => void);

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  attrs: Record<string, Attr> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (typeof value === "function") el.addEventListener(key.slice(2), value);
    else if (value === false) continue;
    else if (key === "class") el.className = String(value);
    else el.setAttribute(key, value === true ? "" : String(value));
  }
  for (const child of children) {
    if (child === null || child === false || child === undefined) continue;
    el.append(typeof child === "number" ? String(child) : child);
  }
  return el;
}

export function table(
  caption: string,
  head: string[],
  rows: Array<{ cells: Array<string | Node>; class?: string }>,
  foot: Array<{ cells: Array<string | Node>; class?: string }> = [],
  wrapClass = "",
): HTMLElement {
  const row = (r: { cells: Array<string | Node>; class?: string }) =>
    h(
      "tr",
      r.class ? { class: r.class } : {},
      ...r.cells.map((cell, i) => (i === 0 ? h("th", { scope: "row" }, cell) : h("td", {}, cell))),
    );
  return h(
    "div",
    { class: `table-wrap ${wrapClass}`, tabindex: 0, role: "region", "aria-label": caption },
    h(
      "table",
      {},
      h("caption", { class: "sr-only" }, caption),
      h("thead", {}, h("tr", {}, ...head.map((text) => h("th", { scope: "col" }, text)))),
      h("tbody", {}, ...rows.map(row)),
      foot.length > 0 && h("tfoot", {}, ...foot.map(row)),
    ),
  );
}

export function stat(label: string, value: string, detail: string, alert = false): HTMLElement {
  return h(
    "div",
    { class: alert ? "stat alert" : "stat" },
    h("dt", {}, label),
    h("dd", {}, h("span", { class: "stat-value" }, value), h("span", { class: "stat-detail" }, detail)),
  );
}
