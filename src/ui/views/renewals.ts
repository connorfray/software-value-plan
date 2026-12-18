/**
 * The Renewals page.
 */
import { h } from "../../lib/ui/dom.ts";
import type { RenewalsModel } from "../models/renewals.ts";
import { csvButton, para, renderTable, renderTiles, section } from "./render.ts";

export function renderRenewals(m: RenewalsModel): HTMLElement {
  return h(
    "div",
    { class: "page renewals-page" },
    h("h1", {}, "Renewals"),
    para(m.exit, "lede"),
    renderTiles(m.tiles),
    section("Active contracts, by next decision", "contracts", renderTable(m.table, "wide")),
    section("Renewals CSV", "renewals-csv", csvButton(m.csv, "Download the renewals CSV")),
  );
}
