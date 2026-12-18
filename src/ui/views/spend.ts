/**
 * The Spend page.
 */
import { h } from "../../lib/ui/dom.ts";
import type { SpendModel } from "../models/spend.ts";
import { csvButton, para, renderTable, section } from "./render.ts";

export function renderSpend(m: SpendModel): HTMLElement {
  return h(
    "div",
    { class: "page spend-page" },
    h("h1", {}, "Spend"),
    section("AP tie", "tie", para(m.tieNote, "fine"), renderTable(m.tie, "narrow")),
    section("Already in effect at close", "step0", para(m.step0Note, "fine"), renderTable(m.step0)),
    section(
      "Spend by vendor",
      "vendors",
      para("Pick a publisher to see its contracts and AP lines.", "fine"),
      renderTable(m.vendors),
      m.selected
        ? h(
            "div",
            { class: "drill", id: "drill" },
            h("h3", {}, m.selected.vendor),
            para(m.selected.note, "fine"),
            renderTable(m.selected.contracts),
            renderTable(m.selected.lines),
            h("p", { class: "no-print" }, h("a", { href: "#/spend" }, "Close")),
          )
        : null,
    ),
    section("Unmapped spend", "unmapped", para("In scope and counted, but matched to no vendor or contract.", "fine"), renderTable(m.unmapped)),
    section("Outside scope, by account", "out-of-scope", para("Listed, never counted.", "fine"), renderTable(m.outOfScope, "narrow")),
    section(
      "Downloads",
      "downloads",
      para("The invented AP export and contract list behind every figure, as CSV files made in your browser.", "fine"),
      h("p", { class: "buttons" }, csvButton(m.apCsv, "Download the AP export"), " ", csvButton(m.contractsCsv, "Download the contract list")),
    ),
  );
}
