/**
 * The Negotiations page and one page per vendor. The opening ask and the give and get are the
 * negotiator's judgment; every other figure is computed.
 */
import { PEOPLE } from "../../demo/company.ts";
import type { FundInputs } from "../../demo/fund.ts";
import { negotiationInput } from "../../demo/negotiations.ts";
import { daysBetween, resolve } from "../../engine/dates.ts";
import { negotiationMath, type NegotiationMath, referenceGap } from "../../engine/negotiation.ts";
import { computePlan, type NegotiationPlan, type Plan } from "../../engine/plan.ts";
import { stageLabel } from "../../engine/stages.ts";
import { cents, count, dateLabel, money, signedPercent, upperFirst } from "../text.ts";
import { itemHref, noticeText, startByText, type Pair, type TableModel } from "./shared.ts";

export const SELECTION_RULE = [
  "A vendor qualifies through an identified or validated right-size or reprice whose notice, or next window, falls within 365 days.",
  "The plan takes the top three by vendor run-rate at close, and breaks ties by the larger base saving.",
];

export const NEGOTIATION_FOOTER = "The opening ask and the give and get are the negotiator's judgment. Everything else is computed.";

export const REFERENCE_LABEL = "Price benchmark from your pricing data provider (per unit, a year)";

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

export interface LadderRung {
  label: string;
  value: number;
  text: string;
  kind: "ask" | "target" | "today" | "walk" | "quote";
}

export interface CheckModel {
  title: string;
  /** The result in a word or two, and how to mark it. The words carry the meaning; the mark only repeats it. */
  result: string;
  tone: "pass" | "fail" | "note";
  lines: string[];
}

export interface NegotiationModel {
  slug: string;
  title: string;
  vendor: string;
  itemHref: string;
  header: Pair[];
  position: Pair[];
  ladder: LadderRung[];
  ladderTable: TableModel;
  warning: string | null;
  leverage: { badge: string; sentence: string };
  alternatives: Pair[];
  alternativesNote: string | null;
  checks: CheckModel[];
  give: string[];
  get: string[];
  termsToFix: string[];
  timeline: TableModel;
  reference: { label: string; value: string; gaps: string[] };
  opening: number;
  footer: string;
}

/** A percentage gap against the price typed in, in words. */
export function gapWords(gap: number): string {
  if (gap === 0) return "the same as the price you entered";
  return `${Math.abs(gap).toFixed(2)}% ${gap > 0 ? "above" : "below"} the price you entered`;
}

function leverageSentence(m: NegotiationMath): { badge: string; sentence: string } {
  if (m.leverage === "strong") {
    return {
      badge: "Strong",
      sentence: `The walk-away, ${money(m.walkAway)}, is below today's prices at the target scope, ${money(m.c0)}: the vendor has to beat today to keep the business.`,
    };
  }
  if (m.leverage === "credible") {
    return {
      badge: "Credible",
      sentence: `The walk-away, ${money(m.walkAway)}, is at or below the first quote at the target scope, ${money(m.cq)}, but not below today's prices, ${money(m.c0)}.`,
    };
  }
  return {
    badge: "Weak",
    sentence: `The walk-away, ${money(m.walkAway)}, is above the first quote at the target scope, ${money(m.cq)}: the vendor can hold its quote. Build an alternative first.`,
  };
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

function personText(name: string): string {
  const p = PEOPLE.find((x) => x.name === name);
  return p ? `${p.name} (${p.role}, ${p.org})` : name;
}

export interface NegotiationOptions {
  /** An opening ask typed on the page, in place of the one on file. */
  opening?: number | null;
  /** A reference price typed on the page, per unit a year. */
  referencePrice?: number | null;
}

export function negotiationFromPlan(plan: Plan, n: NegotiationPlan, options: NegotiationOptions = {}): NegotiationModel | null {
  const input = n.input;
  if (!input || !n.checks) return null;
  const item = n.item;
  const c = item.contract;
  const d = plan.dates;
  const opening = options.opening ?? input.openingAsk;
  const m = negotiationMath(c, item.o, input, item.baseline.r0, item.splits.base.r1, item.effective, d, opening);
  const vendorContracts = plan.baseline.contracts.filter((b) => b.contract.vendor === c.vendor && !b.ended);
  const termEnd = item.timing?.window.termEnd ?? resolve(c.termEnd, d.asOf);

  const header: Pair[] = [
    { label: "Contracts", value: vendorContracts.map((b) => `${b.contract.title} ${money(b.r0)}`).join("; ") },
    { label: "Vendor run-rate at close", value: money(n.vendorRunRate), note: `${money(item.baseline.r0)} of it renews here` },
    { label: "Renewal", value: dateLabel(item.effective), note: `The term ends ${dateLabel(termEnd)}` },
    { label: "Notice", value: noticeText(item), note: `${c.noticeDays} days before the term ends` },
    { label: "Start by", value: startByText(item) },
    { label: "Owner", value: personText(item.o.owner) },
    { label: "Vendor contacts", value: input.contacts.map(personText).join("; ") },
  ];

  const paid = c.lines.length > 0
    ? `${c.lines.map((l) => `${c.lines.length > 1 ? `${l.name} ` : ""}${count(l.q)} ${l.unit} × ${money(l.p)}`).join(" + ")}${c.fee ? ` + ${c.feeLabel} ${money(c.fee)}` : ""} = ${money(item.baseline.r0)} a year`
    : `${money(item.baseline.r0)} a year`;
  const clause = c.clause;
  const quotes = [
    item.o.firstQuote ? `First quote: ${item.o.firstQuote.text}${input.claimedDiscount ? `, sold as "${input.claimedDiscount.percent}% off list"` : ""}.` : "",
    input.reducedQuote ? `Reduced quote: ${count(input.reducedQuote.quantity)} ${c.lines[0]?.unit ?? "units"} for ${money(input.reducedQuote.amount)}.` : "",
  ].filter(Boolean);
  const position: Pair[] = [
    { label: "Paid", value: `${paid}${c.reseller ? `, through ${c.reseller}` : ", direct"}` },
    { label: "Used", value: item.o.evidence.filter((e) => !/quote/i.test(e.source)).map((e) => e.text).join(" ") || "No usage evidence on file." },
    {
      label: "Cap",
      value: c.capPercent === null ? "No renewal cap" : `${c.capPercent}% at renewal`,
      note: c.cutAtRenewal ? "Units can be cut at renewal." : c.cutAnyTime ? "Units can be cut at any time." : "Units cannot be cut at renewal.",
    },
    {
      label: "Change of control",
      value: clause ? (clause.flag && !clause.consentOnFile ? clause.flag : `${clause.effect}; consent ${clause.consentOnFile ? "on file" : "not on file"}.`) : "No change-of-control or assignment clause.",
    },
    {
      label: "True-up",
      value: n.checks.trueUp ? `${n.checks.trueUp.line}: ${count(n.checks.trueUp.units)} over at true-up, ${money(n.checks.trueUp.amount)} a year.` : "None on file.",
    },
    { label: "Quotes", value: quotes.join(" ") || "No quote on file." },
  ];

  const ladder: LadderRung[] = [
    { label: "Opening ask", value: opening, text: options.opening != null ? `${money(opening)} (typed on this page)` : `${input.openingText}`, kind: "ask" as const },
    { label: "Target", value: m.target, text: `${item.o.cases.base.label} = ${money(m.target)}`, kind: "target" as const },
    { label: "Today's prices at the target scope", value: m.c0, text: money(m.c0), kind: "today" as const },
    { label: "Walk-away", value: m.walkAway, text: `${money(m.walkAway)} (${m.walkAwayBasis})`, kind: "walk" as const },
    { label: "First quote at the target scope", value: m.cq, text: money(m.cq), kind: "quote" as const },
  ].sort((a, b) => a.value - b.value);

  const alternatives: Pair[] = [
    { label: "No deal", value: money(m.noDeal), note: m.noDealBasis },
    {
      label: "Switch",
      value: `${money(m.switchCost)} a year`,
      note: `${input.switchOption.text}; one-time ${money(input.switchOption.oneTime)} (${input.switchOption.oneTimeText}) spread over the ${m.hold.toFixed(2)} years left in the hold.`,
    },
    { label: "Walk-away", value: money(m.walkAway), note: `The lower of the two: ${m.walkAwayBasis}. This is the best alternative to a deal.` },
  ];
  const alternativesNote = clause && !clause.consentOnFile && clause.kind === "change of control" ? "The capped no-deal price assumes the waiver." : null;

  const checks: CheckModel[] = [];
  const ch = n.checks;
  if (ch.stay && input.reducedQuote) {
    const s = ch.stay;
    const unit = c.lines[0]?.unit.replace(/s$/, "") ?? "unit";
    checks.push({
      title: "Stay test",
      result: s.pass ? "Pass" : "Fail",
      tone: s.pass ? "pass" : "fail",
      lines: [
        s.pass
          ? `The reduced quote passes: cutting ${count(s.cut_quantity)} ${c.lines[0]?.unit ?? "units"} at today's ${money(s.unit_price)} allows up to ${money(s.max_reduced_price)}, and the quote is ${money(s.reduced_price)}.`
          : `The reduced quote fails the stay test by ${cents(s.overcharge)} (${cents(s.implied_unit_after_cut ?? 0)} a ${unit}, ${signedPercent(s.implied_unit_change_percent ?? 0)}).`,
        `Cutting ${count(s.cut_quantity)} ${c.lines[0]?.unit ?? "units"} at today's ${money(s.unit_price)} should bring ${money(s.full_price)} down to ${money(s.max_reduced_price)} or less; the reduced quote is ${money(s.reduced_price)}.`,
      ],
    });
  }
  if (ch.discount && input.claimedDiscount) {
    const x = ch.discount;
    checks.push({
      title: "Claimed discount",
      result: x.pass ? "Pass" : "Fail",
      tone: x.pass ? "pass" : "fail",
      lines: [
        x.pass
          ? `The quote gives ${x.effective_discount_percent.toFixed(2)}% off ${money(x.list_price)}, at least the ${x.contracted_discount_percent}% claimed.`
          : `The claimed ${x.contracted_discount_percent}% is really ${x.effective_discount_percent.toFixed(2)}% off ${money(x.list_price)}: the net should be ${cents(x.contracted_net_price)}, so the quote is ${cents(x.shortfall_per_unit)} a ${c.lines[0]?.unit.replace(/s$/, "") ?? "unit"} short.`,
      ],
    });
  }
  if (ch.prepay) {
    const p = ch.prepay;
    const ten = plan.prepay && plan.prepay.item === item ? plan.prepay.tenPercent : null;
    checks.push({
      title: "Prepayment",
      result: p.recommendation === "prepay" ? "Prepay" : "Do not prepay",
      tone: p.recommendation === "prepay" ? "pass" : "fail",
      lines: [
        `${p.years} years upfront at ${Math.round(p.discount * 100)}% off ${money(p.annual)}: ${cents(p.cashAtSigning)} at signing, ${cents(p.extraCash)} extra cash, ${cents(p.saving)} a year saved if accepted.`,
        `Implied return ${p.impliedReturn === null ? "none in the band" : `${p.impliedReturn.toFixed(2)}%`} against a ${p.costOfDebt}% cost of debt, so ${p.recommendation}.${ten && ten.impliedReturn !== null ? ` At 10% off, the implied return is ${ten.impliedReturn.toFixed(2)}%.` : ""}`,
      ],
    });
  }
  if (ch.terms.length > 0) {
    checks.push({
      title: "Term options against exit",
      result: ch.terms.every((t) => t.beforeExit) ? "All end before exit" : "Some run past exit",
      tone: "note",
      lines: ch.terms.map((t) =>
        t.beforeExit
          ? `${t.years} years at ${money(t.annual)} a year: ends ${dateLabel(t.end)}, before exit on ${dateLabel(d.exit)}.`
          : `${t.years} years at ${money(t.annual)} a year: ends ${dateLabel(t.end)}, with ${cents(t.afterExit)} committed after exit.`,
      ),
    });
  }
  if (ch.trueUp) {
    checks.push({
      title: "True-up",
      result: "Exposure",
      tone: "note",
      lines: [`${ch.trueUp.line}: ${count(ch.trueUp.units)} over today, ${money(ch.trueUp.amount)} a year at today's price. The target buys the deployed count, so the plan carries it as added units.`],
    });
  }

  const timeline: TableModel = {
    caption: "Timeline, counted back from the last safe notice date",
    head: ["Step", "Date", "Status"],
    rows: n.timeline.map((t) => ({ cells: [t.label, dateLabel(t.date), upperFirst(t.status)], class: t.status === "late" ? "late-row" : undefined })),
  };

  const mainLine = item.o.cases.base.lines?.find((l) => l.p !== undefined)?.name ?? c.lines[0]?.name;
  const line = c.lines.find((l) => l.name === mainLine);
  const targetPrice = item.o.cases.base.lines?.find((l) => l.name === mainLine)?.p ?? line?.p;
  const quotePrice = item.o.firstQuote?.lines.find((l) => l.name === mainLine)?.p;
  const ref = options.referencePrice ?? null;
  const gaps: string[] = [];
  if (ref !== null && line) {
    const unit = line.unit.replace(/s$/, "");
    const g1 = targetPrice !== undefined ? referenceGap(targetPrice, ref) : null;
    const g2 = quotePrice !== undefined ? referenceGap(quotePrice, ref) : null;
    const g3 = referenceGap(line.p, ref);
    if (g3 !== null) gaps.push(`Today's price per ${unit}: ${gapWords(g3)}.`);
    if (g2 !== null) gaps.push(`First quote per ${unit}: ${gapWords(g2)}.`);
    if (g1 !== null) gaps.push(`Target per ${unit}: ${gapWords(g1)}.`);
  }

  return {
    slug: input.slug,
    title: `${c.title} renewal`,
    vendor: c.vendor,
    itemHref: itemHref(item),
    header,
    position,
    ladder,
    ladderTable: {
      caption: "Price ladder",
      head: ["Rung", "A year"],
      rows: ladder.map((r) => ({ cells: [r.label, r.text] })),
      numeric: [1],
    },
    warning: m.orderWarning,
    leverage: leverageSentence(m),
    alternatives,
    alternativesNote,
    checks,
    give: input.give,
    get: input.get,
    termsToFix: input.termsToFix,
    timeline,
    reference: { label: REFERENCE_LABEL, value: ref === null ? "none entered" : money(ref), gaps },
    opening,
    footer: NEGOTIATION_FOOTER,
  };
}

export function negotiationModel(asOf: Date, fund: FundInputs | undefined, slug: string, options: NegotiationOptions = {}): NegotiationModel | null {
  const plan = computePlan(asOf, fund);
  const input = negotiationInput(slug);
  if (!input) return null;
  const n = plan.negotiations.find((x) => x.input?.slug === slug);
  if (!n) return null;
  return negotiationFromPlan(plan, n, options);
}

/** Why a vendor with inputs on file is not on the list today. */
export function notListedReason(plan: Plan, slug: string): string {
  const input = negotiationInput(slug);
  if (!input) return "No vendor by that name has negotiation inputs on file.";
  const item = plan.items.find((i) => i.o.id === input.opportunityId);
  if (!item) return "Its plan item is missing.";
  if (item.signed) return `${item.contract.title} is already signed (${stageLabel(item.stage.shown)}).`;
  if (item.notice && daysBetween(plan.dates.asOf, item.notice.lastSafe) > 365) return `Its notice is more than 365 days away (${dateLabel(item.notice.lastSafe)}).`;
  return `${input.vendor} ranks below the top three by run-rate at close today.`;
}
