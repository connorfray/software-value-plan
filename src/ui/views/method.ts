/**
 * The Method page, with the fund inputs held in memory.
 */
import { h } from "../../lib/ui/dom.ts";
import type { FundInputs } from "../../demo/fund.ts";
import type { MethodModel } from "../models/method.ts";
import { para, section } from "./render.ts";

export interface MethodActions {
  onFund: (inputs: FundInputs) => void;
  onReset: () => void;
}

const FIELDS: { key: keyof FundInputs; label: string; step: string }[] = [
  { key: "multiple", label: "Multiple (x)", step: "0.5" },
  { key: "multipleLow", label: "Range, low (x)", step: "0.5" },
  { key: "multipleHigh", label: "Range, high (x)", step: "0.5" },
  { key: "multipleStep", label: "Range step (x)", step: "0.5" },
  { key: "ltmEbitda", label: "LTM EBITDA ($)", step: "100000" },
  { key: "costOfDebt", label: "Cost of debt (% a year)", step: "0.1" },
];

export function renderMethod(m: MethodModel, actions: MethodActions, problems: string[]): HTMLElement {
  const inputs = new Map<keyof FundInputs, HTMLInputElement>();
  const form = h(
    "form",
    {
      class: "fund-form",
      onsubmit: (event: Event) => {
        event.preventDefault();
        const next = { ...m.fund.inputs };
        for (const [key, input] of inputs) next[key] = Number(input.value);
        actions.onFund(next);
      },
    },
    ...FIELDS.map((f) => {
      const input = h("input", { type: "number", id: `fund-${f.key}`, step: f.step, inputmode: "decimal", value: String(m.fund.inputs[f.key]) });
      inputs.set(f.key, input);
      return h("div", { class: "field" }, h("label", { for: `fund-${f.key}` }, f.label), input);
    }),
    h(
      "p",
      { class: "buttons" },
      h("button", { type: "submit", class: "button" }, "Apply"),
      " ",
      h("button", { type: "button", class: "button secondary", onclick: () => actions.onReset() }, "Reset to demo"),
    ),
  );
  return h(
    "div",
    { class: "page method-page" },
    h("h1", {}, "Method"),
    para("Each rule in plain words, with an example from the demo data and the test file that pins it.", "lede"),
    h(
      "ol",
      { class: "rules" },
      ...m.rules.map((r) =>
        h(
          "li",
          { id: `rule-${r.id}` },
          h("h2", {}, `${r.id} ${r.title}`),
          para(r.words),
          para([{ strong: "Example: " }, r.example], "example"),
          para([{ small: `Test: ${r.test}` }], "test-file"),
        ),
      ),
    ),
    section(
      "Fund inputs",
      "fund",
      para(`${m.fund.valuedOn} These inputs live in this tab's memory only and reset when you reload.`, "fine"),
      form,
      problems.length ? h("ul", { class: "warning", role: "alert" }, ...problems.map((p) => h("li", {}, p))) : null,
      para(m.fund.note, "fine"),
    ),
    section("Glossary", "glossary", h("dl", { class: "glossary" }, ...m.glossary.flatMap((g) => [h("dt", {}, g.term), h("dd", {}, g.meaning)]))),
    section("What version 1 does not do", "not-done", h("ul", {}, ...m.notDone.map((t) => h("li", {}, t)))),
    section("Authorship", "authorship", para(m.authorship)),
    section("Disclaimer", "disclaimer", para(m.disclaimer)),
  );
}

