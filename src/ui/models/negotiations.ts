/**
 * The Negotiations page: how the three vendors are chosen, a card for each, and the other vendors
 * with plan items.
 */
import type { FundInputs } from "../../demo/fund.ts";
import { computePlan, type Plan } from "../../engine/plan.ts";
import { dateLabel, money } from "../text.ts";
import { itemHref, startByText, type Pair, type TableModel } from "./shared.ts";
import { leverageSentence } from "./negotiation.ts";

export const SELECTION_RULE = [
  "A vendor qualifies through an identified or validated right-size or reprice whose notice, or next window, falls within 365 days.",
  "The plan takes the top three by vendor run-rate at close, and breaks ties by the larger base saving.",
];

export interface NegotiationCard {
  vendor: string;
  href: string | null;
  title: string;
  rows: Pair[];
  leverage: string | null;
}

export interface NegotiationsModel {
  rule: string[];
  cards: NegotiationCard[];
  others: TableModel;
}

export function negotiationsFromPlan(plan: Plan): NegotiationsModel {
  const cards: NegotiationCard[] = plan.negotiations.map((n) => ({
    vendor: n.vendor,
    href: n.input ? `#/negotiations/${n.input.slug}` : null,
    title: n.item.contract.title,
    rows: [
      { label: "Vendor run-rate at close", value: money(n.vendorRunRate) },
      { label: "Renewal", value: dateLabel(n.item.effective) },
      { label: "Start by", value: startByText(n.item) },
      { label: "Target saving", value: `${money(n.item.s.base)} a year` },
      ...(n.math ? [{ label: "Walk-away", value: `${money(n.math.walkAway)} (${n.math.walkAwayBasis})` }] : []),
    ],
    leverage: n.math ? leverageSentence(n.math).badge : null,
  }));
  const chosen = new Set(plan.negotiations.map((n) => n.vendor));
  const vendorsWithItems = [...new Set(plan.items.filter((i) => i.counted).map((i) => i.contract.vendor))];
  const otherRows = vendorsWithItems
    .filter((v) => !chosen.has(v))
    .map((v) => {
      const rate = plan.baseline.vendors.find((x) => x.vendor === v)?.runRate ?? 0;
      const items = plan.items.filter((i) => i.counted && i.contract.vendor === v);
      const open = items.filter((i) => !i.signed);
      const qualifies = open.some(
        (i) => i.notice && i.notice.daysLeft >= 0 && i.notice.daysLeft <= 365 && i.splits.base.levers.some((l) => l === "right-size" || l === "reprice"),
      );
      let reason: string;
      if (qualifies) reason = "Qualifies, but ranks below the top three by run-rate";
      else if (open.length === 0) reason = "Already signed";
      else if (open.every((i) => i.splits.base.levers.every((l) => l === "eliminate" || l === "consolidate"))) reason = "Retire or consolidate only";
      else reason = "Notice more than 365 days away";
      return { v, rate, reason, items };
    })
    .sort((a, b) => b.rate - a.rate);
  return {
    rule: SELECTION_RULE,
    cards,
    others: {
      caption: "Other vendors with plan items",
      head: ["Vendor", "Run-rate at close", "Plan items", "Why not in the top three"],
      rows: otherRows.map((x) => ({
        cells: [x.v, money(x.rate), x.items.map((i) => ({ text: i.o.id, href: itemHref(i) })).flatMap((l, k) => (k === 0 ? [l] : [", ", l])), x.reason],
      })),
      numeric: [1],
    },
  };
}

export function negotiationsModel(asOf: Date, fund?: FundInputs): NegotiationsModel {
  return negotiationsFromPlan(computePlan(asOf, fund));
}
