/**
 * The Negotiations page with its three cards, and the full page for one vendor.
 */
import { h } from "../../lib/ui/dom.ts";
import type { NegotiationModel, NegotiationsModel } from "../models/negotiations.ts";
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

export interface NegotiationActions {
  onOpening: (value: number | null) => void;
  onReference: (value: number | null) => void;
}

function ladderView(m: NegotiationModel): HTMLElement {
  const max = Math.max(...m.ladder.map((r) => r.value));
  const min = Math.min(...m.ladder.map((r) => r.value));
  const span = Math.max(1, max - min);
  return h(
    "ol",
    { class: "ladder", "aria-label": "Price ladder, lowest first" },
    ...m.ladder.map((r) => {
      const bar = h("span", { class: `ladder-bar ladder-${r.kind}` });
      // Geometry only, set through the style object, which the page's security policy allows.
      bar.style.width = `${Math.round(30 + ((r.value - min) / span) * 70)}%`;
      return h("li", {}, h("span", { class: "ladder-label" }, r.label), h("span", { class: "ladder-track" }, bar), h("span", { class: "ladder-value" }, r.text));
    }),
  );
}

function numberField(id: string, label: string, value: number | null, placeholder: string, onSet: (v: number | null) => void): HTMLElement {
  const input = h("input", { type: "number", id, min: "0", step: "any", inputmode: "decimal", placeholder });
  if (value !== null) input.value = String(value);
  const apply = () => {
    const raw = input.value.trim();
    if (raw === "") return onSet(null);
    const v = Number(raw);
    if (Number.isFinite(v) && v > 0) onSet(v);
  };
  input.addEventListener("change", apply);
  return h("div", { class: "field" }, h("label", { for: id }, label), input);
}

export function renderNegotiation(m: NegotiationModel, actions: NegotiationActions, typedOpening: number | null, referencePrice: number | null): HTMLElement {
  return h(
    "div",
    { class: "page negotiation-page" },
    h("p", { class: "crumb no-print" }, h("a", { href: "#/negotiations" }, "Negotiations"), " / ", m.vendor),
    h("h1", {}, m.title),
    renderPairs(m.header, "pairs header-pairs"),
    section("Position", "position", renderPairs(m.position, "pairs")),
    section(
      "Price ladder",
      "ladder",
      ladderView(m),
      renderTable(m.ladderTable),
      m.warning ? h("p", { class: "warning", role: "status" }, h("strong", {}, "Check the order: "), m.warning) : null,
      h(
        "div",
        { class: "no-print" },
        numberField("opening-input", "Try another opening ask (a year)", typedOpening, "the ask on file", actions.onOpening),
      ),
    ),
    section(
      "Leverage",
      "leverage",
      h("p", {}, h("span", { class: `badge badge-${m.leverage.badge.toLowerCase()}` }, m.leverage.badge), " ", m.leverage.sentence),
    ),
    section("Alternatives: the best alternative to a deal", "alternatives", renderPairs(m.alternatives, "pairs"), m.alternativesNote ? para(m.alternativesNote, "fine") : null),
    section(
      "Checks",
      "checks",
      ...m.checks.map((c) =>
        h(
          "div",
          { class: "check" },
          h("h3", {}, c.title, " ", h("span", { class: `tag tag-${c.tone}` }, c.result)),
          ...c.lines.map((l) => para(l)),
        ),
      ),
    ),
    section(
      "Give and get",
      "give-get",
      h(
        "div",
        { class: "two-lists" },
        h("div", {}, h("h3", {}, "Give"), h("ul", {}, ...m.give.map((g) => h("li", {}, g)))),
        h("div", {}, h("h3", {}, "Get"), h("ul", {}, ...m.get.map((g) => h("li", {}, g)))),
      ),
      h("h3", {}, "Terms to fix while leverage lasts"),
      h("ul", {}, ...m.termsToFix.map((t) => h("li", {}, t))),
    ),
    section("Timeline", "timeline", renderTable(m.timeline)),
    section(
      "Outside price data",
      "reference-price",
      numberField("reference-input", m.reference.label, referencePrice, m.reference.value, actions.onReference),
      para(referencePrice === null ? "None entered. Only a percentage gap is ever shown." : "Only the percentage gap is shown:", "fine"),
      m.reference.gaps.length ? h("ul", {}, ...m.reference.gaps.map((g) => h("li", {}, g))) : null,
    ),
    h(
      "footer",
      { class: "page-foot" },
      para(m.footer),
      h("p", { class: "no-print" }, h("button", { type: "button", class: "button", onclick: () => window.print() }, "Print this page"), " ", h("a", { href: m.itemHref }, "See the plan row")),
    ),
  );
}
