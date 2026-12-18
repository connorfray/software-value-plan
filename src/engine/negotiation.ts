/**
 * M19 negotiation. The walk-away is the best alternative to a deal: the lower of what happens
 * with no deal and what switching costs a year over the hold. The opening ask is typed in; every
 * other figure is computed.
 */
import { discountVsList, priorBusinessDay, roundMoney as r, roundPercent, trueUpExposure } from "../lib/contract-math/math.ts";
import { stayTest, type StayTestResult } from "../lib/contract-math/deals.ts";
import type { DiscountVsListResult } from "../lib/contract-math/math.ts";
import type { Contract } from "../demo/contracts.ts";
import type { NegotiationInput } from "../demo/negotiations.ts";
import type { Opportunity } from "../demo/opportunities.ts";
import { addDays, addMonths, daysBetween, monthFraction, type PlanDates } from "./dates.ts";
import { termLines } from "./levers.ts";
import { prepayTest, type PrepayResult } from "./prepay.ts";

export type Leverage = "strong" | "credible" | "weak";

export interface TimelineStep {
  label: string;
  date: Date;
  status: "done" | "due today" | "late" | "upcoming";
}

export interface TermOption {
  years: number;
  annual: number;
  end: Date;
  beforeExit: boolean;
  afterExit: number;
}

export interface NegotiationMath {
  /** H = max(1, monthFraction(effective, exit) / 12): the years left in the hold. */
  hold: number;
  r0: number;
  /** Today's prices at the target scope: r(Σ q1 × p0 + F0). */
  c0: number;
  /** The first quote at the target scope: r(Σ q1 × p_quote + F_quote). */
  cq: number;
  target: number;
  noDeal: number;
  noDealBasis: string;
  switchCost: number;
  walkAway: number;
  walkAwayBasis: "no deal" | "switch";
  opening: number;
  orderWarning: string | null;
  leverage: Leverage;
}

export function negotiationMath(
  c: Contract,
  o: Opportunity,
  input: NegotiationInput,
  r0: number,
  r1: number,
  effective: Date,
  dates: PlanDates,
  opening: number,
): NegotiationMath {
  const hold = Math.max(1, monthFraction(effective, dates.exit) / 12);
  const lines = termLines(c, o.cases.base);
  const c0 = r(lines.reduce((sum, l) => sum + l.q1 * l.p0, 0) + c.fee);
  const quote = o.firstQuote;
  const cq = quote
    ? r(lines.reduce((sum, l) => sum + l.q1 * (quote.lines.find((x) => x.name === l.name)?.p ?? l.p0), 0) + (quote.fee ?? c.fee))
    : c0;
  let noDeal: number;
  let noDealBasis: string;
  if (c.capPercent === null) {
    noDeal = cq;
    noDealBasis = "No cap, so with no deal the first quote stands.";
  } else if (c.cutAtRenewal) {
    noDeal = r(c0 * (1 + c.capPercent / 100));
    noDealBasis = `Units can be cut at renewal, so with no deal you pay today's prices at the target scope plus the ${c.capPercent}% cap.`;
  } else {
    noDeal = r(r0 * (1 + c.capPercent / 100));
    noDealBasis = `Units cannot be cut, so with no deal you pay today's run-rate plus the ${c.capPercent}% cap.`;
  }
  const switchCost = r(input.switchOption.annual + input.switchOption.oneTime / hold);
  const walkAway = Math.min(noDeal, switchCost);
  const target = r1;
  let orderWarning: string | null = null;
  if (!(opening <= target && target <= walkAway)) {
    orderWarning =
      opening > target
        ? "The opening ask is above the target. Open at or below the target."
        : "The target is above the walk-away. Lower the target or improve the alternative.";
  }
  const leverage: Leverage = walkAway < c0 ? "strong" : walkAway <= cq ? "credible" : "weak";
  return {
    hold,
    r0,
    c0,
    cq,
    target,
    noDeal,
    noDealBasis,
    switchCost,
    walkAway,
    walkAwayBasis: noDeal <= switchCost ? "no deal" : "switch",
    opening,
    orderWarning,
    leverage,
  };
}

/** Steps counted back from the last safe notice date. */
export function timeline(lastSafe: Date, approvalDays: number, startBy: Date, asOf: Date, done: string[]): TimelineStep[] {
  const approvals = priorBusinessDay(addDays(lastSafe, -approvalDays));
  const steps: [string, Date][] = [
    ["Start", startBy],
    ["Alternatives due", priorBusinessDay(addDays(approvals, -45))],
    ["First proposal", priorBusinessDay(addDays(approvals, -30))],
    ["Final offer", priorBusinessDay(addDays(approvals, -10))],
    ["Approvals", approvals],
    ["Notice", lastSafe],
  ];
  return steps.map(([label, date]) => {
    const gap = daysBetween(asOf, date);
    const status: TimelineStep["status"] = done.includes(label) ? "done" : gap === 0 ? "due today" : gap < 0 ? "late" : "upcoming";
    return { label, date, status };
  });
}

export interface NegotiationChecks {
  stay: StayTestResult | null;
  discount: DiscountVsListResult | null;
  prepay: PrepayResult | null;
  terms: TermOption[];
  trueUp: { line: string; units: number; amount: number } | null;
}

export function negotiationChecks(
  c: Contract,
  o: Opportunity,
  input: NegotiationInput,
  r0: number,
  r1: number,
  effective: Date,
  dates: PlanDates,
  costOfDebt: number,
): NegotiationChecks {
  const line = c.lines[0];
  let stay: StayTestResult | null = null;
  if (input.reducedQuote && line) {
    stay = stayTest({
      fullPrice: r0,
      reducedPrice: input.reducedQuote.amount,
      cutQuantity: line.q - input.reducedQuote.quantity,
      unitPrice: line.p,
      fullQuantity: line.q,
    });
  }
  let discount: DiscountVsListResult | null = null;
  if (input.claimedDiscount && c.listPrice !== null && o.firstQuote) {
    const quoted = o.firstQuote.lines.find((x) => x.name === input.claimedDiscount?.line)?.p;
    if (quoted !== undefined) {
      discount = discountVsList({ listPrice: c.listPrice, quotedPrice: quoted, contractedDiscountPercent: input.claimedDiscount.percent });
    }
  }
  const prepay = o.prepayOffer ? prepayTest(r1, o.prepayOffer.years, o.prepayOffer.discount, costOfDebt) : null;
  const terms: TermOption[] = input.termOptions.map((t) => {
    const end = addDays(addMonths(effective, 12 * t.years), -1);
    const beforeExit = daysBetween(end, dates.exit) >= 0;
    return {
      years: t.years,
      annual: t.annual,
      end,
      beforeExit,
      afterExit: beforeExit ? 0 : r((t.annual * monthFraction(addDays(dates.exit, 1), end)) / 12),
    };
  });
  let trueUp: NegotiationChecks["trueUp"] = null;
  if (c.trueUp) {
    const l = c.lines.find((x) => x.name === c.trueUp?.line);
    if (l) {
      const t = trueUpExposure({ entitledQuantity: l.q, deployedQuantity: c.trueUp.deployed, unitPrice: l.p });
      trueUp = { line: l.name, units: t.over_deployment_units, amount: t.exposure_amount };
    }
  }
  return { stay, discount, prepay, terms, trueUp };
}

/** The gap between a price and a reference price typed in, in percent. Only the percentage is shown. */
export function referenceGap(price: number, referencePrice: number | null): number | null {
  if (referencePrice === null || !Number.isFinite(referencePrice) || referencePrice <= 0) return null;
  return roundPercent(((price - referencePrice) / referencePrice) * 100);
}
