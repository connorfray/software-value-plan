/**
 * The Method page: each rule in plain words with a demo example and the test file that pins it,
 * a glossary, what version 1 does not do, the fund inputs, authorship and the disclaimer.
 */
import { DEMO_FUND_INPUTS, FUND, type FundInputs } from "../../demo/fund.ts";
import { fiscalYearLabel } from "../../engine/dates.ts";
import { computePlan, type Plan } from "../../engine/plan.ts";
import { cents, dateLabel, money, multipleLabel, range, shortMoney, signedMoney, signedPercent } from "../text.ts";
import { mathSentences } from "./plan.ts";

export interface MethodRule {
  id: string;
  title: string;
  words: string;
  example: string;
  test: string;
}

export interface MethodModel {
  rules: MethodRule[];
  glossary: { term: string; meaning: string }[];
  notDone: string[];
  fund: { inputs: FundInputs; demo: FundInputs; note: string; valuedOn: string };
  authorship: string;
  disclaimer: string;
}

export const AUTHORSHIP_PARAGRAPH =
  "Specified and directed by Connor Fray, who set the requirements, chose the method and reviewed the result. The code was written by Claude Code, an AI coding tool from Anthropic. No figure on the page comes from an AI model: every number is computed by plain code with tests.";

export const DISCLAIMER = "A management view for planning, not accounting, legal, investment or quality-of-earnings advice.";

export const NOT_DONE = [
  "No price data beyond the labelled input on each negotiation page, which you type yourself.",
  "No savings rules of thumb: every saving comes from a contract's own terms and the evidence on file.",
  "No AI-made numbers: every figure is computed by plain code with tests.",
  "One company only, with no roll-up across a fund's companies.",
  "Companies valued on EBITDA only.",
  "No file import: the AP export and the contracts are invented demo data.",
  "The AP export stands in for the general ledger.",
  "Notice dates move back over weekends but not over holidays.",
];

export const FUND_NOTE = "Valued on EBITDA. A company valued on revenue (ARR) needs a margin view, which version 1 does not build.";

export const GLOSSARY: { term: string; meaning: string }[] = [
  { term: "LTM", meaning: "The last twelve months: here, the 12 full months before the close month." },
  { term: "Close", meaning: "The day the fund bought the company. The plan counts its 100 days from it." },
  { term: "Exit", meaning: "The day the fund plans to sell, 48 months after close." },
  { term: "Run-rate at close", meaning: "What the contracts in force the day before close cost for a year, plus spend without a contract." },
  { term: "Step 0", meaning: "Run-rate at close less LTM, per contract: changes already in effect at close, with a reason." },
  { term: "R0 and R1", meaning: "A contract's run-rate on today's terms, and on the target or signed terms." },
  { term: "S", meaning: "The saving a year: the run-rate before the change less the run-rate after it." },
  { term: "Eliminate", meaning: "Retire a contract. It saves exactly its run-rate at close." },
  { term: "Right-size", meaning: "Pay for fewer units, valued at today's price, so a unit cut is never counted as a rate win." },
  { term: "Reprice", meaning: "Pay less per unit or a lower fixed fee for the units kept." },
  { term: "Identified, validated, contracted, realized", meaning: "The stages of a saving: found; backed by dated evidence and the owner's agreement; signed; seen on invoices." },
  { term: "In-year", meaning: "The part of a saving that lands in a fiscal year, from its effective date." },
  { term: "Last safe notice", meaning: "The notice date, moved back to the business day before when it falls on a weekend." },
  { term: "Start-by", meaning: "The last day to start the work: last safe notice less the approval and work leads." },
  { term: "Walk-away", meaning: "The best alternative to a deal: the lower of no deal and switching." },
  { term: "Negotiation performance", meaning: "The first quote at final scope less the signed price. Below the line." },
  { term: "Cost avoidance", meaning: "The first quote at final scope less the higher of the signed price and today's prices. Below the line." },
  { term: "EV", meaning: "Enterprise value: signed savings times the fund's EBITDA multiple." },
  { term: "Quality-of-earnings review", meaning: "A buyer's or lender's check that reported earnings are real and repeatable." },
  { term: "True-up", meaning: "A bill for units deployed beyond the units paid for." },
  { term: "Change of control", meaning: "A clause that lets a vendor act when the company is sold. The close was one." },
  { term: "Double-running", meaning: "Paying for two tools at once while one replaces the other." },
];

export function methodFromPlan(plan: Plan): MethodModel {
  const d = plan.dates;
  const b = plan.baseline;
  const fy = fiscalYearLabel(d.fiscalYear);
  const fyNext = fiscalYearLabel(d.nextFiscalYear);
  const item = (id: string) => plan.items.find((i) => i.o.id === id);
  const base = (id: string) => plan.baseline.contracts.find((x) => x.contract.id === id);
  const tessaly = item("OP-01");
  const forms = item("OP-05");
  const endpoint = item("OP-06");
  const hollowell = item("OP-07");
  const guard = item("OP-08");
  const wrenfield = item("OP-09");
  const quartz = item("OP-10");
  const docs = base("quillstream-docs-enterprise");
  const ostrava = base("ostrava-assistant-enterprise");
  const aldertree = base("aldertree-knowledge-base");
  const skerry = plan.commitments.find((m) => m.contract.id === "skerry-sd-wan");
  const tessalyNeg = plan.negotiations.find((n) => n.input?.slug === "tessaly");
  const p = plan.prepay?.result;
  const signed = plan.totals.signed.base.s;

  const rules: MethodRule[] = [
    {
      id: "M1",
      title: "Dates",
      words:
        "Every date is a calendar date, worked in UTC. Today is your device's local date, or the date in ?asof=YYYY-MM-DD at the start of the address. Demo dates are written relative to today, so the plan reads the same on any day. The fiscal year starts in July and is named for the year it ends. Close is the first day of the month two months back; exit is 48 months after close.",
      example: `Today ${dateLabel(d.asOf)}: close ${dateLabel(d.close)}, ${`day ${d.planDay}`} of the plan, exit ${dateLabel(d.exit)}, fiscal year ${fy}.`,
      test: "test/dates.test.ts",
    },
    {
      id: "M2",
      title: "LTM",
      words: "LTM is the 12 full months before the close month, frozen at close. AP months after it only feed the invoice check.",
      example: `LTM runs ${range(dateLabel(d.ltmStart), dateLabel(d.ltmEnd))}: ${money(b.ltm)}.`,
      test: "test/baseline.test.ts",
    },
    {
      id: "M3",
      title: "Booking by service period",
      words:
        "A line books into the months of its service period by the days inside each month, with running totals so the parts add back to the line to the cent. A line with no service dates books in its accounting month.",
      example: docs
        ? `Quillstream Docs Enterprise was billed once for three years: ${money(docs.invoicedInWindow)} invoiced inside the LTM window, ${money(docs.ltm)} booked in it.`
        : "",
      test: "test/booking.test.ts",
    },
    {
      id: "M4",
      title: "Scope and matching",
      words:
        "Only ledger accounts 6100 (software) and 6150 (cloud hosting) count. A line matches a contract by its PO first, then by the supplier or card merchant name with company suffixes stripped, and otherwise shows as unmapped spend, which still counts.",
      example: `OSPRAY MAIL LLC matches Osprey Mail by name; LOWMOOR*WHITEBOARD matches Lowmoor; unmapped card and invoice spend comes to ${money(b.tie.unmapped)} in LTM.`,
      test: "test/attribution.test.ts",
    },
    {
      id: "M5",
      title: "AP tie",
      words:
        "LTM expense is AP invoiced inside the window, less the parts that book outside it, plus the parts of earlier or later lines that book inside it. Vendor totals plus unmapped spend less LTM expense must be zero.",
      example: `${money(b.tie.invoicedInWindow)} - ${money(b.tie.deferredOut)} + ${money(b.tie.releasedIn)} = ${money(b.tie.ltmExpense)}; check ${cents(b.tie.check)}.`,
      test: "test/booking.test.ts",
    },
    {
      id: "M6",
      title: "Run-rate at close and Step 0",
      words:
        "Per contract, the run-rate at close is units times unit price plus any fixed fee, on the terms in force the day before close, or zero if it ended before close. Usage and spend without a contract use LTM less one-time items. Step 0 is run-rate at close less LTM, per contract, with the first reason that fits.",
      example: ostrava ? `Ostrava Assistant Enterprise: ${signedMoney(ostrava.step0)}, started inside the window. Run-rate at close ${money(b.runRateAtClose)}.` : "",
      test: "test/baseline.test.ts",
    },
    {
      id: "M7",
      title: "Baseline check",
      words:
        "Twelve times the amount booked in the last full month before close must be within 2% of the run-rate at close. Until it is, or a note explains the gap, the contract's savings show no higher than identified. Usage contracts skip the check.",
      example: aldertree
        ? `Aldertree Knowledge Base: AP runs at ${money(aldertree.apRate)} a year against ${money(aldertree.r0)} (${signedPercent(aldertree.checkGapPercent ?? 0)}), so OP-14 shows identified.`
        : "",
      test: "test/baseline.test.ts",
    },
    {
      id: "M8",
      title: "Lever split",
      words:
        "Each case is split in a fixed order: eliminate, then right-size at today's price, then reprice, so a unit cut is never booked as a rate win. Reprice carries any rounding cent. Low is the case with the least saving.",
      example: tessaly ? `${tessaly.contract.title}: ${mathSentences(tessaly, "base").slice(0, 2).join(" ")}` : "",
      test: "test/levers.test.ts",
    },
    {
      id: "M9",
      title: "Consolidation",
      words:
        "Retiring one contract into a line of another saves the retired run-rate, less the units added to the receiving line at today's price. Paying for both while the move happens is a one-time double-running cost, split across fiscal years by month.",
      example: forms
        ? `Quillstream Forms into Glasswing Survey: ${money(forms.s.base)} a year; double-running ${money(forms.costs.find((c) => c.kind === "double-running")?.amount ?? 0)} once.`
        : "",
      test: "test/levers.test.ts",
    },
    {
      id: "M10",
      title: "Stages",
      words:
        "Validated needs sourced, dated evidence, an owner's agreement and a passed baseline check. Contracted also needs a signature after close, a contract reference and an effective date. Realized also needs invoices that show the new price. An item shows at the highest gate it passes, never above where it is marked.",
      example: wrenfield ? `${wrenfield.contract.title} is marked realized but shows ${wrenfield.stage.shown}: its invoices still show the old price.` : "",
      test: "test/stages.test.ts",
    },
    {
      id: "M11",
      title: "Realization",
      words:
        "For each closed month from the effective month, the expected amount is the new run-rate over 12. A month fails if it is over by more than $50 or 1% of the expected amount, whichever is larger.",
      example:
        guard && wrenfield
          ? `${guard.contract.title} is seen on invoices, ${money(guard.realization?.realizedToDate ?? 0)} realized to date. ${wrenfield.contract.title} is leaking ${money(wrenfield.realization?.leak ?? 0)}.`
          : "",
      test: "test/realization.test.ts",
    },
    {
      id: "M12",
      title: "Timing",
      words:
        "The last safe notice is the notice date, moved back to the business day before when it falls on a weekend; holidays are not counted. Start-by is the last safe notice less an approval lead (5, 15 or 30 days by run-rate) and a work lead (eliminate 14, right-size 30, reprice 60, consolidate 90 days), on a business day. A missed notice on a contract that renews by itself slips the saving a full term.",
      example:
        endpoint && hollowell
          ? `${endpoint.contract.title}: start by ${endpoint.startBy ? dateLabel(endpoint.startBy) : ""}, ${endpoint.daysLate} days late. ${hollowell.contract.title}: notice missed, the saving slips to ${dateLabel(hollowell.effective)}.`
          : "",
      test: "test/timing.test.ts",
    },
    {
      id: "M13",
      title: "In-year value",
      words: "In-year value is the saving times the months it is live in the fiscal year, over 12. Run-rate and in-year are always shown apart.",
      example: tessaly ? `${tessaly.contract.title}, effective ${dateLabel(tessaly.effective)}: ${fy} ${money(tessaly.inYear.base.thisYear)}, ${fyNext} ${money(tessaly.inYear.base.nextYear)}.` : "",
      test: "test/timing.test.ts",
    },
    {
      id: "M14",
      title: "One-time items",
      words:
        "Costs and credits never enter the saving, the run-rate, EBITDA or value, and are never multiplied. Each cost is dated, which sets its fiscal year. Payback is costs over a month of the base saving.",
      example: forms ? `Quillstream Forms: ${money(forms.costTotal)} of one-time costs, payback ${forms.payback?.toFixed(1) ?? ""} months.` : "",
      test: "test/timing.test.ts",
    },
    {
      id: "M15",
      title: "Negotiation performance and cost avoidance",
      words:
        "Where a first quote is on file, negotiation performance is that quote at final scope less the signed price, and cost avoidance is the quote less the higher of the signed price and today's prices. Both are shown below the line.",
      example: quartz?.quote ? `${quartz.contract.title}: performance ${money(quartz.quote.np)}, avoidance ${money(quartz.quote.ca)}.` : "",
      test: "test/golden.test.ts",
    },
    {
      id: "M16",
      title: "Value",
      words:
        "Only savings shown as contracted or realized carry the fund's multiple. The pipeline is shown but never multiplied, and Step 0, one-time items, negotiation performance and cost avoidance never enter it.",
      example: `${money(signed)} signed a year times ${multipleLabel(plan.fund.multiple)} = ${money(plan.value.ev)} (${range(shortMoney(plan.value.sensitivity[0]?.ev ?? 0), shortMoney(plan.value.sensitivity[plan.value.sensitivity.length - 1]?.ev ?? 0))}).`,
      test: "test/value.test.ts",
    },
    {
      id: "M17",
      title: "Prepayment",
      words:
        "Paying several years upfront for a discount is a loan to the vendor. Its implied return is found by halving the search 80 times between -50% and 100%; prepay only if it beats the cost of debt.",
      example: p ? `Brightwater, ${p.years} years at ${Math.round(p.discount * 100)}% off: ${p.impliedReturn?.toFixed(2) ?? "none"}% against ${p.costOfDebt}%, so ${p.recommendation}.` : "",
      test: "test/prepay.test.ts",
    },
    {
      id: "M18",
      title: "Commitments",
      words:
        "For each active contract: the expense still to book to the earlier of its locked-through date and exit, the cash still to pay after invoices already in AP, what runs past exit, and each renewal decision before exit.",
      example: skerry ? `Skerry SD-WAN runs to ${dateLabel(skerry.lockedThrough)}, with ${cents(skerry.afterExit)} committed after exit.` : "",
      test: "test/commitments.test.ts",
    },
    {
      id: "M19",
      title: "Negotiation",
      words:
        "The walk-away is the lower of no deal (the renewal cap applied) and switching (its yearly price plus its one-time cost spread over the years left in the hold). Leverage is strong if the walk-away is below today's prices at the target scope, credible if it is at or below the first quote, and weak otherwise.",
      example: tessalyNeg?.math ? `Tessaly: walk-away ${money(tessalyNeg.math.walkAway)} (${tessalyNeg.math.walkAwayBasis}), leverage ${tessalyNeg.math.leverage}.` : "",
      test: "test/negotiation.test.ts",
    },
    {
      id: "M20",
      title: "Display",
      words:
        "Tiles show short money with M or K; tables show cents only when a value has them. Dates read like Thu, Dec 17, 2026, and ranges are written with \"to\".",
      example: `${shortMoney(b.ltm)}, ${shortMoney(signed)}, ${money(b.tie.ltmExpense)}, ${dateLabel(d.asOf)}.`,
      test: "test/models.test.ts",
    },
  ];

  return {
    rules,
    glossary: GLOSSARY,
    notDone: NOT_DONE,
    fund: { inputs: plan.fund, demo: DEMO_FUND_INPUTS, note: FUND_NOTE, valuedOn: `${FUND.name}, ${FUND.vehicle}, values its companies on ${FUND.valuedOn}.` },
    authorship: AUTHORSHIP_PARAGRAPH,
    disclaimer: DISCLAIMER,
  };
}

export function methodModel(asOf: Date, fund?: FundInputs): MethodModel {
  return methodFromPlan(computePlan(asOf, fund));
}
