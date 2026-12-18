/**
 * The Plan page: the 11-bar waterfall, the identity line, the register grouped by when to act,
 * the row detail, tools that do the same job, the Issues list and the register CSV.
 */
import { type FundInputs } from "../../demo/fund.ts";
import { CASES, OVERLAPS, type CaseName } from "../../demo/opportunities.ts";
import { contract as contractById } from "../../demo/contracts.ts";
import { addDays, daysBetween, fiscalYearLabel, formatDate, resolve } from "../../engine/dates.ts";
import type { LeverSplit } from "../../engine/levers.ts";
import { computePlan, type Filter, type Plan, type PlanItem } from "../../engine/plan.ts";
import { leakLimit } from "../../engine/realization.ts";
import { stageLabel, stageRank } from "../../engine/stages.ts";
import { cents, count, dateLabel, money, monthText, plural, range, shortMoney, signedMoney, signedShort } from "../text.ts";
import type { BridgeBar } from "./brief.ts";
import { bridgeTable } from "./brief.ts";
import {
  issueModel,
  itemHref,
  noticeText,
  startByText,
  type CellModel,
  type CsvModel,
  type FlagModel,
  type TableModel,
} from "./shared.ts";

export interface ItemDetail {
  id: string;
  title: string;
  owner: string;
  cases: string;
  evidence: string[];
  math: string[];
  dates: string[];
  checklist: { gate: string; checks: { label: string; passed: boolean }[] }[];
  stageNote: string | null;
  realization: TableModel | null;
  realizationNote: string | null;
  costs: string[];
  prepay: string[] | null;
  quote: string | null;
}

export interface RegisterGroup {
  title: string;
  note: string;
  table: TableModel;
}

export interface PlanModel {
  caseName: CaseName;
  filter: Filter;
  waterfall: { title: string; bars: BridgeBar[]; table: TableModel };
  identity: string;
  groups: RegisterGroup[];
  details: ItemDetail[];
  openId: string | null;
  notEbitda: RegisterGroup;
  overlaps: TableModel;
  issues: FlagModel[];
  csv: CsvModel;
}

export const CASE_LABELS: Record<CaseName, string> = { low: "Low", base: "Base", high: "High" };
export const FILTER_LABELS: Record<Filter, string> = { all: "All stages", signed: "Signed only" };

export function waterfallBars(plan: Plan, caseName: CaseName, filter: Filter): BridgeBar[] {
  const b = plan.baseline;
  const t = plan.totals[filter][caseName];
  const bars: BridgeBar[] = [];
  let level = 0;
  const total = (label: string, value: number) => {
    bars.push({ label, kind: "total", amount: value, from: 0, to: value, short: shortMoney(value), exact: money(value) });
    level = value;
  };
  const step = (label: string, amount: number) => {
    const from = level;
    level = Math.round((level + amount) * 100) / 100;
    bars.push({ label, kind: "step", amount, from, to: level, short: signedShort(amount), exact: signedMoney(amount) });
  };
  total("LTM expense", b.ltm);
  step("Already in effect", b.alreadyInEffect);
  step("Not yet explained", b.notYetExplained);
  total("Run-rate at close", b.runRateAtClose);
  step("Eliminate", -t.bars.eliminate);
  step("Added capacity", -t.bars.addedCapacity);
  step("Fewer units", -t.bars.fewerUnits);
  step("Added units", -t.bars.addedUnits);
  step("Lower rates", -t.bars.lowerRates);
  step("Increases", -t.bars.increases);
  total("Run-rate after the plan", t.runRateAfter);
  return bars;
}

function unitWord(n: number, unit: string): string {
  return n === 1 ? unit.replace(/s$/, "") : unit;
}

/** The lever split in words, step by step. */
export function mathSentences(item: PlanItem, caseName: CaseName): string[] {
  const split: LeverSplit = item.splits[caseName];
  const c = item.contract;
  const out: string[] = [];
  if (split.eliminate !== 0) {
    out.push(`Step 1, eliminate: retire ${c.title}, ${money(split.eliminate)} a year at close.`);
    if (split.addedCapacity !== 0 && item.into) {
      const d = item.o.cases[caseName].addedUnits ?? 0;
      const line = item.into.contract.lines.find((l) => l.name === item.into?.line);
      out.push(
        `Added capacity: ${count(d)} more ${unitWord(d, line?.unit ?? "units")} on ${item.into.contract.title} at today's ${money(line?.p ?? 0)} = ${money(-split.addedCapacity)} a year.`,
      );
      out.push(`Saving: ${money(split.eliminate)} less ${money(-split.addedCapacity)} = ${money(split.s)} a year.`);
    }
    return out;
  }
  let n = 1;
  const multi = new Set(split.steps.map((s) => s.line)).size > 1 || c.lines.length > 1;
  const rightSize = split.steps.filter((s) => s.lever === "right-size");
  if (rightSize.length > 0) {
    const parts = rightSize.map((s) => {
      const what = s.units >= 0 ? `${count(s.units)} fewer ${unitWord(s.units, s.unit)}` : `${count(-s.units)} added ${unitWord(-s.units, s.unit)}`;
      return `${multi ? `${s.line}, ` : ""}${what} at today's ${money(s.price)} = ${money(s.amount)}`;
    });
    out.push(`Step ${n}, right-size: ${parts.join("; ")}.`);
    n += 1;
  }
  const reprice = split.steps.filter((s) => s.lever === "reprice");
  if (reprice.length > 0) {
    const parts = reprice.map((s) => {
      if (s.units === 0 && s.unit === "") return `${s.line} from ${money(s.price)} to ${money(s.toPrice ?? 0)} = ${money(s.amount)}`;
      const diff = Math.round(Math.abs(s.price - (s.toPrice ?? s.price)) * 100) / 100;
      const way = (s.toPrice ?? s.price) < s.price ? "less" : "more";
      return `${multi ? `${s.line}, ` : ""}${count(s.units)} kept ${unitWord(s.units, s.unit)} at ${money(diff)} ${way} = ${money(s.amount)}`;
    });
    out.push(`Step ${n}, reprice: ${parts.join("; ")}.`);
  }
  if (out.length === 0) out.push("No change in this case.");
  const startText = split.start !== split.r0 ? `${money(split.start)} (run-rate at close plus units moved in)` : money(split.start);
  out.push(`Saving: ${startText} less the target ${money(split.r1)} = ${money(split.s)} a year.`);
  return out;
}

function evidenceLines(item: PlanItem, asOf: Date): string[] {
  return item.o.evidence.map((e) => `${dateLabel(resolve(e.date, asOf))}, ${e.source}: ${e.text}`);
}

function dateSentences(item: PlanItem, plan: Plan): string[] {
  const d = plan.dates;
  const fy = fiscalYearLabel(d.fiscalYear);
  const fyNext = fiscalYearLabel(d.nextFiscalYear);
  const out: string[] = [];
  if (item.signed && item.o.signed) {
    out.push(
      `Signed ${dateLabel(resolve(item.o.signed.date, d.asOf))} (${item.o.signed.reference}), effective ${dateLabel(item.effective)}. A signed change is decided, so it gets no notice flags.`,
    );
  } else if (item.timing && item.notice) {
    const t = item.timing;
    const c = item.contract;
    if (item.slipped) {
      out.push(
        `The notice for the term ending ${dateLabel(t.current.termEnd)} was missed (last safe ${dateLabel(t.current.lastSafe)}), so the contract renews to ${dateLabel(t.window.termEnd)} and the saving slips.`,
      );
    }
    const w = item.notice;
    const weekend = daysBetween(w.lastSafe, w.rawNotice) !== 0;
    out.push(
      `${item.slipped ? "Next window: the" : "The"} term ends ${dateLabel(w.termEnd)} with ${c.noticeDays} days' notice, so the raw notice date is ${dateLabel(w.rawNotice)}` +
        (weekend ? `, a weekend day, and the last safe notice is the business day before, ${dateLabel(w.lastSafe)}` : `, which is also the last safe notice`) +
        ` (${w.status === "missed" ? "missed" : w.status === "due_today" ? "due today" : `${plural(w.daysLeft, "day")} left`}).`,
    );
    const levers = item.splits.base.levers.join(" and ");
    const band = item.baseline.r0 <= 50000 ? "up to $50,000" : item.baseline.r0 <= 250000 ? "up to $250,000" : "above $250,000";
    out.push(
      `Approval lead ${item.approvalDays} days (run-rate at close ${money(item.baseline.r0)}, ${band}) plus work lead ${item.workDays} days (${levers}) gives start by ${item.startBy ? dateLabel(item.startBy) : "none"}` +
        (item.late ? `, which was ${plural(item.daysLate, "day")} ago.` : "."),
    );
    out.push(
      item.slipped
        ? `Effective ${dateLabel(item.effective)}, the day after the renewed term ends.`
        : `Effective ${dateLabel(item.effective)}, the day after the term ends.`,
    );
  }
  out.push(`In-year at base: ${fy} ${money(item.inYear.base.thisYear)}, ${fyNext} ${money(item.inYear.base.nextYear)}. Run-rate ${money(item.s.base)} a year.`);
  return out;
}

function realizationTable(item: PlanItem): TableModel | null {
  const real = item.realization;
  if (!real || real.months.length === 0) return null;
  return {
    caption: `Invoice check for ${item.contract.title}`,
    head: ["Month", "Booked", "Expected", "Leak", "Result"],
    rows: real.months.map((m) => ({
      cells: [
        monthText(m.month),
        money(m.booked),
        money(m.expected),
        signedMoney(m.leak),
        m.passed ? "Passes" : `Fails: more than ${money(Math.round(leakLimit(m.expected) * 100) / 100)} over`,
      ],
    })),
    numeric: [1, 2, 3],
  };
}

function realizationNote(item: PlanItem): string | null {
  const real = item.realization;
  if (!real) return null;
  if (real.status === "not yet visible") return "Not yet visible: no closed month since the effective date.";
  if (real.status === "leaking") return `Leaking: ${money(real.leak)} over in total. Ask the vendor for a credit and fix the invoice.`;
  return `Seen on invoices. Realized to date: ${money(real.realizedToDate)}.`;
}

function prepaySentences(plan: Plan, item: PlanItem): string[] | null {
  if (!plan.prepay || plan.prepay.item !== item) return null;
  const p = plan.prepay.result;
  const ten = plan.prepay.tenPercent;
  return [
    `Offer: ${p.years} years paid upfront at ${Math.round(p.discount * 100)}% off ${money(p.annual)} a year (the base target).`,
    `Cash at signing ${cents(p.cashAtSigning)}, which is ${cents(p.extraCash)} more than paying the first year. Saving ${cents(p.saving)} a year, counted as reprice only if the offer is accepted.`,
    `Implied return ${p.impliedReturn === null ? "none in the band" : `${p.impliedReturn.toFixed(2)}%`} against a ${p.costOfDebt}% cost of debt, so ${p.recommendation}. At 10% off, the implied return is ${ten.impliedReturn === null ? "none" : `${ten.impliedReturn.toFixed(2)}%`}.`,
  ];
}

function itemFlags(item: PlanItem): string {
  const flags: string[] = [];
  if (!item.counted) flags.push("Left out of totals");
  if (item.late) flags.push(`Late ${plural(item.daysLate, "day")}`);
  if (item.slipped) flags.push("Notice missed, slips");
  if (!item.baseline.checkExplained && !item.baseline.checkSkipped) flags.push("Baseline check failed");
  if (item.realization?.status === "leaking") flags.push("Leaking");
  if (item.contract.clause && !item.contract.clause.consentOnFile) flags.push("Change of control, no consent");
  if (item.paysBackAfterExit) flags.push("Pays back after exit");
  return flags.join("; ");
}

function stageCell(item: PlanItem): CellModel {
  const shown = stageLabel(item.stage.shown);
  if (item.stage.shown === item.stage.marked) return shown;
  return [shown, " ", { small: `(marked ${item.stage.marked})` }];
}

function registerRow(item: PlanItem, caseName: CaseName) {
  const costs = item.costTotal > 0 ? money(item.costTotal) : "";
  const payback = item.payback !== null ? `${item.payback.toFixed(1)} months` : item.noPayback ? "No payback" : "";
  return {
    id: `row-${item.o.id}`,
    class: item.counted ? (item.late ? "late-row" : undefined) : "excluded-row",
    cells: [
      [{ text: item.o.id, href: itemHref(item) }] as CellModel,
      item.contract.title,
      stageCell(item),
      `${money(item.s.low)} / ${money(item.s.base)} / ${money(item.s.high)}`,
      money(item.inYear[caseName].thisYear),
      startByText(item),
      noticeText(item),
      dateLabel(item.effective),
      costs,
      payback,
      itemFlags(item),
    ],
  };
}

const REGISTER_HEAD = (fy: string) => ["ID", "Saving", "Stage shown", "Low / base / high", fy, "Start by", "Notice", "Effective", "One-time costs", "Payback", "Flags"];

export function itemDetail(plan: Plan, item: PlanItem): ItemDetail {
  const g = item.stage;
  const checklist = [
    { gate: "Validated", checks: g.validated },
    { gate: "Contracted", checks: g.contracted },
    { gate: "Realized", checks: g.realized },
  ];
  let stageNote: string | null = null;
  if (stageRank(g.shown) < stageRank(g.marked)) {
    stageNote = `Marked ${g.marked}, shown ${g.shown}: the next gate is not passed yet.`;
  }
  if (g.signedBeforeClose) stageNote = "Signed before close: this change belongs in run-rate at close, so it is left out of the plan.";
  const costs = item.costs.map((c) =>
    c.until
      ? `${c.label}: ${money(c.amount)}, ${range(dateLabel(c.date), dateLabel(c.until))}, split by month across fiscal years.`
      : `${c.label}: ${money(c.amount)} on ${dateLabel(c.date)}.`,
  );
  if (item.costTotal > 0) {
    costs.push(
      item.payback !== null
        ? `Payback ${item.payback.toFixed(1)} months: ${money(item.costTotal)} of one-time costs against ${money(item.s.base)} a year.`
        : "No payback: the base saving is not above zero.",
    );
  }
  let quote: string | null = null;
  if (item.quote && item.o.firstQuote) {
    const q = item.quote;
    quote = `First quote ${item.o.firstQuote.text}: ${money(q.cq)} at final scope. Today's prices at final scope ${money(q.c0)}; ${item.signed ? "signed" : "target"} ${money(q.c1)}. Negotiation performance ${money(q.np)}; cost avoidance ${money(q.ca)}. Neither enters EBITDA.`;
  }
  return {
    id: item.o.id,
    title: `${item.o.id}: ${item.o.title}`,
    owner: item.o.owner,
    cases: `Cases: ${CASES.map((n) => `${n} ${item.o.cases[n].label} (${money(item.s[n])})`).join("; ")}.`,
    evidence: evidenceLines(item, plan.dates.asOf),
    math: mathSentences(item, "base"),
    dates: dateSentences(item, plan),
    checklist,
    stageNote,
    realization: realizationTable(item),
    realizationNote: realizationNote(item),
    costs,
    prepay: prepaySentences(plan, item),
    quote,
  };
}

export function registerCsv(plan: Plan): CsvModel {
  const fy = fiscalYearLabel(plan.dates.fiscalYear);
  const fyNext = fiscalYearLabel(plan.dates.nextFiscalYear);
  const d = (x: Date | null) => (x ? formatDate(x) : "");
  return {
    filename: `register-${formatDate(plan.dates.asOf)}.csv`,
    head: [
      "ID",
      "Saving",
      "Contract",
      "Vendor",
      "Owner",
      "Stage shown",
      "Stage marked",
      "Counted",
      "S low",
      "S base",
      "S high",
      "Run-rate at close",
      `${fy} in-year (base)`,
      `${fyNext} in-year (base)`,
      "Start by",
      "Last safe notice",
      "Effective",
      "One-time costs",
      "Payback months",
      "Negotiation performance",
      "Cost avoidance",
      "Credits",
      "Flags",
    ],
    rows: plan.items.map((i) => [
      i.o.id,
      i.o.title,
      i.contract.title,
      i.contract.vendor,
      i.o.owner,
      i.stage.shown,
      i.stage.marked,
      i.counted ? "yes" : "no",
      i.s.low,
      i.s.base,
      i.s.high,
      i.baseline.r0,
      i.inYear.base.thisYear,
      i.inYear.base.nextYear,
      d(i.startBy),
      d(i.notice?.lastSafe ?? null),
      d(i.effective),
      i.costTotal,
      i.payback,
      i.quote?.np ?? null,
      i.quote?.ca ?? null,
      i.credits,
      itemFlags(i),
    ]),
  };
}

/** Whether the register lists an item under a filter: Signed only lists counted, signed items. */
export function listedUnder(filter: Filter, item: PlanItem): boolean {
  return filter === "all" || (item.counted && item.signed);
}

/**
 * The filter to use when a link opens one item. Signed only would hide an unsigned item and its
 * detail, so opening one switches the register to All stages; otherwise the filter on screen stays.
 */
export function filterToShow(plan: Plan, filter: Filter, openId: string | null): Filter {
  const item = openId ? plan.items.find((i) => i.o.id === openId) : undefined;
  return item && !listedUnder(filter, item) ? "all" : filter;
}

export function planFromPlan(plan: Plan, caseName: CaseName, filter: Filter, openId: string | null): PlanModel {
  const d = plan.dates;
  const fy = fiscalYearLabel(d.fiscalYear);
  const t = plan.totals[filter][caseName];
  const bars = waterfallBars(plan, caseName, filter);
  const visible = plan.items.filter((i) => listedUnder(filter, i));
  const counted = visible.filter((i) => i.counted);
  const head = REGISTER_HEAD(fy);
  const in60 = addDays(d.asOf, 60);

  const groupDefs: { title: string; note: string; test: (i: PlanItem) => boolean }[] = [
    { title: "Late", note: "Start-by has passed and the item is not signed.", test: (i) => !i.signed && i.late },
    { title: "Signed", note: "Contracted or realized. These carry the multiple.", test: (i) => i.signed },
    {
      title: "Start in the next 60 days",
      note: `Start by ${dateLabel(in60)} or sooner.`,
      test: (i) => !i.signed && !i.late && i.startBy !== null && daysBetween(i.startBy, in60) >= 0,
    },
    {
      title: "Later this fiscal year",
      note: `Start by ${dateLabel(d.fyEnd)} or sooner.`,
      test: (i) => !i.signed && !i.late && i.startBy !== null && daysBetween(i.startBy, in60) < 0 && daysBetween(i.startBy, d.fyEnd) >= 0,
    },
    {
      title: "Next fiscal year or later",
      note: `Start after ${dateLabel(d.fyEnd)}.`,
      test: (i) => !i.signed && !i.late && i.startBy !== null && daysBetween(i.startBy, d.fyEnd) < 0,
    },
  ];
  const placed = new Set<string>();
  const groups: RegisterGroup[] = [];
  for (const g of groupDefs) {
    const chosen = counted.filter((i) => !placed.has(i.o.id) && g.test(i)).sort((a, b) => {
      const ad = a.startBy ?? a.effective;
      const bd = b.startBy ?? b.effective;
      return daysBetween(bd, ad) || b.s.base - a.s.base;
    });
    chosen.forEach((i) => placed.add(i.o.id));
    if (chosen.length === 0) continue;
    groups.push({
      title: g.title,
      note: g.note,
      table: { caption: g.title, head, rows: chosen.map((i) => registerRow(i, caseName)), numeric: [4, 8] },
    });
  }
  const leftOut = visible.filter((i) => !i.counted);
  if (leftOut.length > 0) {
    groups.push({
      title: "Left out of every total",
      note: "A bad case order or a signed date before close. See Issues.",
      table: { caption: "Left out of every total", head, rows: leftOut.map((i) => registerRow(i, caseName)), numeric: [4, 8] },
    });
  }

  const withNotEbitda = plan.items.filter((i) => i.counted && (i.quote || i.credits > 0 || i.costTotal > 0 || (plan.prepay && plan.prepay.item === i)));
  const notEbitda: RegisterGroup = {
    title: "Not EBITDA",
    note: "Never in S, run-rate, EBITDA or value, and never multiplied.",
    table: {
      caption: "Not EBITDA",
      head: ["ID", "Item", "Negotiation performance", "Cost avoidance", "Credits", "One-time costs", "Prepayment cash"],
      rows: withNotEbitda.map((i) => ({
        cells: [
          [{ text: i.o.id, href: itemHref(i) }],
          `${i.contract.title}${i.signed ? " (signed)" : ""}`,
          i.quote ? money(i.quote.np) : "",
          i.quote ? money(i.quote.ca) : "",
          i.credits > 0 ? money(i.credits) : "",
          i.costTotal > 0 ? money(i.costTotal) : "",
          plan.prepay && plan.prepay.item === i ? `${money(plan.prepay.result.extraCash)} extra if prepaid` : "",
        ],
      })),
      numeric: [2, 3, 4, 5],
    },
  };

  const overlaps: TableModel = {
    caption: "Tools that do the same job",
    head: ["Keep", "Retire", "Why", "Plan item", "Base saving"],
    rows: OVERLAPS.map((o) => {
      const item = plan.items.find((i) => i.o.id === o.opportunityId);
      const keep = contractById(o.keep);
      const drop = contractById(o.drop);
      const rate = (id: string) => plan.baseline.contracts.find((b) => b.contract.id === id)?.r0 ?? 0;
      return {
        cells: [
          `${keep.title} (${money(rate(keep.id))})`,
          `${drop.title} (${money(rate(drop.id))})`,
          o.text,
          item ? [{ text: item.o.id, href: itemHref(item) }] : "",
          item ? money(item.s.base) : "",
        ],
      };
    }),
    numeric: [4],
  };

  const open = openId ? plan.items.find((i) => i.o.id === openId) ?? null : null;
  return {
    caseName,
    filter,
    waterfall: {
      title: `${FILTER_LABELS[filter]}, ${CASE_LABELS[caseName].toLowerCase()} case`,
      bars,
      table: bridgeTable("The waterfall as a table", bars),
    },
    identity: `Run-rate at close ${money(t.runRateAtClose)} minus savings ${money(t.s)} = run-rate after the plan ${money(t.runRateAfter)} (check ${cents(t.check)})`,
    groups,
    details: plan.items.map((i) => itemDetail(plan, i)),
    openId: open ? open.o.id : null,
    notEbitda,
    overlaps,
    issues: plan.issues.map(issueModel),
    csv: registerCsv(plan),
  };
}

export function planModel(asOf: Date, fund: FundInputs | undefined, caseName: CaseName = "base", filter: Filter = "all", openId: string | null = null): PlanModel {
  return planFromPlan(computePlan(asOf, fund), caseName, filter, openId);
}
