/**
 * The Plan: toggles, the 11-bar waterfall, the identity line, the register with row detail,
 * the Not EBITDA group, tools that do the same job, Issues and the register CSV.
 */
import { h } from "../../lib/ui/dom.ts";
import { CASES, type CaseName } from "../../demo/opportunities.ts";
import type { Filter } from "../../engine/plan.ts";
import { CASE_LABELS, FILTER_LABELS, type ItemDetail, type PlanModel } from "../models/plan.ts";
import { waterfallChart } from "./charts.ts";
import { chartWithTable, csvButton, para, renderFlags, renderTable, section } from "./render.ts";

export interface PlanActions {
  onCase: (c: CaseName) => void;
  onFilter: (f: Filter) => void;
}

function toggleGroup<T extends string>(label: string, options: { value: T; text: string }[], current: T, onPick: (v: T) => void): HTMLElement {
  return h(
    "div",
    { class: "toggle-group", role: "group", "aria-label": label },
    h("span", { class: "toggle-label" }, label),
    ...options.map((o) =>
      h(
        "button",
        {
          type: "button",
          class: o.value === current ? "toggle on" : "toggle",
          "aria-pressed": o.value === current ? "true" : "false",
          onclick: () => onPick(o.value),
        },
        o.text,
      ),
    ),
  );
}

function list(items: string[], cls = ""): HTMLElement {
  return h("ul", cls ? { class: cls } : {}, ...items.map((t) => h("li", {}, t)));
}

export function renderDetail(d: ItemDetail): HTMLElement {
  return h(
    "div",
    { class: "detail", id: `detail-${d.id}`, tabindex: -1 },
    h("h3", {}, d.title),
    para(`Owner: ${d.owner}. ${d.cases}`, "fine"),
    h("h4", {}, "Evidence"),
    d.evidence.length ? list(d.evidence) : para("No evidence on file yet.", "fine"),
    h("h4", {}, "The math, base case"),
    list(d.math),
    h("h4", {}, "Dates"),
    list(d.dates),
    h("h4", {}, "Stage checklist"),
    d.stageNote ? para(d.stageNote, "fine") : null,
    h(
      "div",
      { class: "checklist" },
      ...d.checklist.map((g) =>
        h(
          "div",
          {},
          h("h5", {}, g.gate),
          h("ul", {}, ...g.checks.map((c) => h("li", { class: c.passed ? "pass" : "fail" }, h("span", { class: "tag" }, c.passed ? "Yes" : "No"), ` ${c.label}`))),
        ),
      ),
    ),
    d.realization || d.realizationNote ? h("h4", {}, "Invoices after the change") : null,
    d.realizationNote ? para(d.realizationNote, "fine") : null,
    d.realization ? renderTable(d.realization) : null,
    d.costs.length ? h("h4", {}, "One-time costs") : null,
    d.costs.length ? list(d.costs) : null,
    d.quote ? h("h4", {}, "Against the first quote (not EBITDA)") : null,
    d.quote ? para(d.quote, "fine") : null,
    d.prepay ? h("h4", {}, "Prepayment test") : null,
    d.prepay ? list(d.prepay) : null,
    h("p", { class: "no-print" }, h("a", { href: "#/plan" }, "Close the detail")),
  );
}

export function renderPlan(m: PlanModel, actions: PlanActions): HTMLElement {
  const toggles = h(
    "div",
    { class: "toggles no-print" },
    toggleGroup("Case", CASES.map((c) => ({ value: c, text: CASE_LABELS[c] })), m.caseName, actions.onCase),
    toggleGroup("Stages", (["all", "signed"] as Filter[]).map((f) => ({ value: f, text: FILTER_LABELS[f] })), m.filter, actions.onFilter),
  );
  const chart = waterfallChart(m.waterfall.bars, `Waterfall, ${m.waterfall.title}: ${m.waterfall.bars.map((b) => `${b.label} ${b.exact}`).join(", ")}`, {
    width: 760,
    height: 260,
    labelChars: 9,
  });
  const waterfallList = h(
    "ol",
    { class: "bridge-list" },
    ...m.waterfall.bars.map((b) => h("li", { class: b.kind === "total" ? "total" : "" }, h("span", {}, b.label), h("span", { class: "num" }, b.exact))),
  );

  const groups = m.groups.map((g) => {
    const tableEl = renderTable(g.table, "register");
    if (m.openId) {
      const row = tableEl.querySelector(`#row-${m.openId}`);
      const detail = m.details.find((d) => d.id === m.openId);
      if (row && detail) {
        const td = h("td", { colspan: String(g.table.head.length) }, renderDetail(detail));
        row.classList.add("open-row");
        row.after(h("tr", { class: "detail-row" }, td));
      }
    }
    return h("div", { class: "register-group" }, h("h3", {}, g.title), para(g.note, "fine"), tableEl);
  });

  return h(
    "div",
    { class: "page plan-page" },
    h("h1", {}, "Plan"),
    para("Every saving, split into eliminate, right-size and reprice, timed to its notice date and staged until invoices show it. Pick a row's ID to see its working.", "lede"),
    toggles,
    section(
      `Waterfall: ${m.waterfall.title}`,
      "waterfall",
      chartWithTable(chart, renderTable(m.waterfall.table)),
      waterfallList,
      para(m.identity, "identity"),
    ),
    section("Register", "register", ...groups),
    section(m.notEbitda.title, "not-ebitda", para(m.notEbitda.note, "fine"), renderTable(m.notEbitda.table, "grey")),
    section("Tools that do the same job", "overlaps", renderTable(m.overlaps)),
    section("Issues", "issues", m.issues.length ? renderFlags(m.issues, "issues") : para("No issues today.", "fine")),
    section("Register CSV", "register-csv", para("Every item with its cases, stages, dates and below-the-line figures.", "fine"), csvButton(m.csv, "Download the register CSV")),
  );
}
