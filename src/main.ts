/**
 * The hash router. Every route renders the strings and rows of a pure model with createElement
 * and textContent. ?asof=YYYY-MM-DD before the # pins the date; ?print=a4 puts the brief on an
 * A4 page when printed.
 */
import "./style.css";
import "./print.css";
import { DEMO_FUND_INPUTS, fundInputProblems, type FundInputs } from "./demo/fund.ts";
import type { CaseName } from "./demo/opportunities.ts";
import { readAsOf } from "./engine/dates.ts";
import { computePlan, type Filter } from "./engine/plan.ts";
import { h } from "./lib/ui/dom.ts";
import { briefFromPlan } from "./ui/models/brief.ts";
import { methodFromPlan } from "./ui/models/method.ts";
import { negotiationFromPlan, notListedReason } from "./ui/models/negotiation.ts";
import { negotiationsFromPlan } from "./ui/models/negotiations.ts";
import { filterToShow, planFromPlan } from "./ui/models/plan.ts";
import { renewalsFromPlan } from "./ui/models/renewals.ts";
import { asOfParts } from "./ui/models/shared.ts";
import { spendFromPlan } from "./ui/models/spend.ts";
import { renderBrief } from "./ui/views/brief.ts";
import { renderMethod } from "./ui/views/method.ts";
import { renderNegotiation } from "./ui/views/negotiation.ts";
import { renderNegotiations } from "./ui/views/negotiations.ts";
import { renderPlan } from "./ui/views/plan.ts";
import { renderRenewals } from "./ui/views/renewals.ts";
import { renderSpend } from "./ui/views/spend.ts";

const choice = readAsOf(window.location.search);
const query = new URLSearchParams(window.location.search);
if (query.get("print") === "a4") document.documentElement.classList.add("print-a4");

const state = {
  fund: { ...DEMO_FUND_INPUTS } as FundInputs,
  fundProblems: [] as string[],
  caseName: "base" as CaseName,
  filter: "all" as Filter,
  opening: new Map<string, number | null>(),
  reference: new Map<string, number | null>(),
};

interface Route {
  page: string;
  param: string | null;
}

function parseRoute(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter((p) => p !== "");
  return { page: parts[0] ?? "", param: parts[1] ? decodeURIComponent(parts[1]) : null };
}

const TITLES: Record<string, string> = {
  "": "Brief",
  plan: "Plan",
  negotiations: "Negotiations",
  spend: "Spend",
  renewals: "Renewals",
  method: "Method",
};

function setNav(page: string): void {
  const current = page === "" ? "brief" : page;
  for (const a of Array.from(document.querySelectorAll<HTMLAnchorElement>(".tabs a"))) {
    if (a.dataset.route === current) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  }
  document.documentElement.dataset.route = current;
}

function setAsOfLine(): void {
  const line = document.getElementById("asof-line");
  if (!line) return;
  const plan = computePlan(choice.asOf, state.fund);
  const parts = asOfParts(plan.dates);
  const children: (Node | string)[] = [];
  parts.forEach((p, i) => {
    if (i > 0) children.push(h("span", { class: "sep", "aria-hidden": "true" }, " · "));
    children.push(h("span", {}, p));
  });
  if (choice.pinned) children.push(h("span", { class: "pinned" }, " (date set in the address)"));
  if (choice.note) children.push(h("span", { class: "asof-note", role: "status" }, ` ${choice.note}`));
  line.replaceChildren(...children);
}

function notFound(text: string): HTMLElement {
  return h("div", { class: "page" }, h("h1", {}, "Not found"), h("p", {}, text, " ", h("a", { href: "#/" }, "Go to the brief.")));
}

function view(route: Route): HTMLElement {
  const plan = computePlan(choice.asOf, state.fund);
  switch (route.page) {
    case "":
      return renderBrief(briefFromPlan(plan), {
        onMultiple: (value) => {
          state.fund = { ...state.fund, multiple: value };
          render(false);
        },
      });
    case "plan": {
      let openId: string | null = null;
      if (route.param === "signed") state.filter = "signed";
      else if (route.param === "all") state.filter = "all";
      else if (route.param) openId = route.param.toUpperCase();
      if (openId && !plan.items.some((i) => i.o.id === openId)) return notFound(`No plan item ${route.param}.`);
      state.filter = filterToShow(plan, state.filter, openId);
      return renderPlan(planFromPlan(plan, state.caseName, state.filter, openId), {
        onCase: (c) => {
          state.caseName = c;
          render(false);
        },
        onFilter: (f) => {
          state.filter = f;
          render(false);
        },
      });
    }
    case "negotiations": {
      if (!route.param) return renderNegotiations(negotiationsFromPlan(plan));
      const slug = route.param.toLowerCase();
      const n = plan.negotiations.find((x) => x.input?.slug === slug);
      if (!n) return notFound(notListedReason(plan, slug));
      const typed = state.opening.get(slug) ?? null;
      const reference = state.reference.get(slug) ?? null;
      const model = negotiationFromPlan(plan, n, { opening: typed, referencePrice: reference });
      if (!model) return notFound("No negotiation inputs on file for this vendor.");
      return renderNegotiation(
        model,
        {
          onOpening: (v) => {
            state.opening.set(slug, v);
            render(false);
          },
          onReference: (v) => {
            state.reference.set(slug, v);
            render(false);
          },
        },
        typed,
        reference,
      );
    }
    case "spend": {
      const model = spendFromPlan(plan, route.param ? route.param.toLowerCase() : null);
      if (route.param && !model.selected) return notFound("No vendor at this address in the spend by vendor.");
      return renderSpend(model);
    }
    case "renewals":
      return renderRenewals(renewalsFromPlan(plan));
    case "method":
      return renderMethod(
        methodFromPlan(plan),
        {
          onFund: (inputs) => {
            const problems = fundInputProblems(inputs);
            state.fundProblems = problems;
            if (problems.length === 0) state.fund = inputs;
            render(false);
          },
          onReset: () => {
            state.fund = { ...DEMO_FUND_INPUTS };
            state.fundProblems = [];
            render(false);
          },
        },
        state.fundProblems,
      );
    default:
      return notFound("There is no page at this address.");
  }
}

/** Renders the current route. A route change moves focus to the page; a change on the page keeps the scroll position and focus. */
function render(routeChanged: boolean): void {
  const app = document.getElementById("app");
  if (!app) return;
  const route = parseRoute(window.location.hash);
  const scrollY = window.scrollY;
  const active = document.activeElement instanceof HTMLElement && app.contains(document.activeElement) ? document.activeElement.id : "";
  setNav(route.page);
  setAsOfLine();
  let content: HTMLElement;
  try {
    content = view(route);
  } catch (error) {
    content = h("div", { class: "page" }, h("h1", {}, "Something went wrong"), h("p", {}, error instanceof Error ? error.message : String(error)));
  }
  app.replaceChildren(content);
  document.title = `${TITLES[route.page] ?? "Not found"} · Software Value Plan`;
  if (routeChanged) {
    focusRoute(route, app);
  } else {
    window.scrollTo(0, scrollY);
    if (active) document.getElementById(active)?.focus({ preventScroll: true });
  }
}

function focusRoute(route: Route, app: HTMLElement): void {
  const target =
    (route.page === "plan" && route.param && document.getElementById(`detail-${route.param.toUpperCase()}`)) ||
    (route.page === "spend" && route.param && document.getElementById("drill")) ||
    null;
  if (target) {
    target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
    target.scrollIntoView({ block: "start" });
  } else {
    app.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

document.getElementById("print-button")?.addEventListener("click", () => window.print());
window.addEventListener("hashchange", () => render(true));
render(false);
const initial = parseRoute(window.location.hash);
if (initial.param) {
  const target = document.getElementById(initial.page === "plan" ? `detail-${initial.param.toUpperCase()}` : "drill");
  target?.scrollIntoView({ block: "start" });
}
