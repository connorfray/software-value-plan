/**
 * The Negotiations page with its three cards.
 */
import { h } from "../../lib/ui/dom.ts";
import type { NegotiationsModel } from "../models/negotiations.ts";
import { para, renderPairs, renderTable, section } from "./render.ts";

export function renderNegotiations(m: NegotiationsModel): HTMLElement {
  return h(
    "div",
    { class: "page negotiations-page" },
    h("h1", {}, "Negotiations"),
    section("How the three are chosen", "selection", ...m.rule.map((r) => para(r))),
    h(
      "div",
      { class: "cards" },
      ...m.cards.map((c) =>
        h(
          "article",
          { class: "card" },
          h("h2", {}, c.href ? h("a", { href: c.href }, c.vendor) : c.vendor),
          para(c.title, "fine"),
          renderPairs(c.rows, "pairs compact"),
          c.leverage ? h("p", { class: "badge-line" }, h("span", { class: `badge badge-${c.leverage.toLowerCase()}` }, `Leverage: ${c.leverage}`)) : null,
          c.href ? h("p", {}, h("a", { href: c.href, class: "button" }, "Open the negotiation page")) : para("No negotiation inputs on file.", "fine"),
        ),
      ),
    ),
    section("Other vendors with plan items", "others", renderTable(m.others)),
  );
}
