/**
 * The whole plan for one as-of date, composed from the pure engine functions: baseline, levers,
 * stages, timing, realization, commitments and negotiations. Fund inputs only change the value
 * lines and the prepayment test, so everything else is cached by date.
 */
import { roundMoney as r, trueUpExposure } from "../lib/contract-math/math.ts";
import { generateAp } from "../demo/ap.ts";
import { CONTRACTS, contract as contractById, type Contract } from "../demo/contracts.ts";
import { DEMO_FUND_INPUTS, type FundInputs } from "../demo/fund.ts";
import { NEGOTIATIONS, type NegotiationInput } from "../demo/negotiations.ts";
import { CASES, OPPORTUNITIES, STAGES, type CaseName, type OneTimeCost, type Opportunity, type Stage } from "../demo/opportunities.ts";
import { baselineOf, buildBaseline, type Baseline, type ContractBaseline } from "./baseline.ts";
import { commitmentOf, type Commitment, type SignedChange } from "./commitments.ts";
import { addDays, daysBetween, formatDate, monthFraction, planDates, resolve, type PlanDates } from "./dates.ts";
import { splitCase, sumBars, termLines, workLeadDays, type Bars, type LeverSplit } from "./levers.ts";
import { negotiationChecks, negotiationMath, timeline, type NegotiationChecks, type NegotiationMath, type TimelineStep } from "./negotiation.ts";
import { prepayTest, type PrepayResult } from "./prepay.ts";
import { realization, type Realization } from "./realization.ts";
import { stageOf, type StageResult } from "./stages.ts";
import { approvalLeadDays, contractTiming, costByFiscalYear, inYearPair, startByDate, type ContractTiming, type NoticeWindow } from "./timing.ts";
import { valueOf, type ValueResult } from "./value.ts";

export type Filter = "all" | "signed";

export interface CostItem {
  opportunityId: string;
  kind: OneTimeCost["kind"];
  label: string;
  amount: number;
  /** The day it is dated, or the first day of its period. */
  date: Date;
  /** The last day of its period, for double-running. */
  until: Date | null;
  earlier: number;
  thisYear: number;
  nextYear: number;
  later: number;
}

export interface QuoteResult {
  /** The first quote at final scope. */
  cq: number;
  /** Today's prices at final scope. */
  c0: number;
  /** The target or signed run-rate. */
  c1: number;
  /** Negotiation performance: Cq - C1. */
  np: number;
  /** Cost avoidance: max(0, Cq - max(C1, C0)). */
  ca: number;
}

export interface PlanItem {
  o: Opportunity;
  contract: Contract;
  baseline: ContractBaseline;
  /** For a consolidation: the receiving contract, its line and the day units are added. */
  into: { contract: Contract; line: string; start: Date } | null;
  splits: Record<CaseName, LeverSplit>;
  s: Record<CaseName, number>;
  /** S low ≤ S base ≤ S high, and signed items have three equal cases. */
  caseOrderOk: boolean;
  stage: StageResult;
  /** Counted in every total: the case order holds and nothing was signed before close. */
  counted: boolean;
  /** Shown as contracted or realized. */
  signed: boolean;
  timing: ContractTiming | null;
  /** The notice window the plan works to. Null for a signed item, which is decided. */
  notice: NoticeWindow | null;
  effective: Date;
  slipped: boolean;
  approvalDays: number;
  workDays: number;
  startBy: Date | null;
  late: boolean;
  daysLate: number;
  inYear: Record<CaseName, { thisYear: number; nextYear: number }>;
  costs: CostItem[];
  costTotal: number;
  /** Months to pay back the one-time costs from the base saving, to one decimal. Null when there are no costs. */
  payback: number | null;
  noPayback: boolean;
  paysBackAfterExit: boolean;
  quote: QuoteResult | null;
  credits: number;
  realization: Realization | null;
}

export interface KnownIncrease {
  contract: Contract;
  line: string;
  units: number;
  amount: number;
}

export interface Totals {
  bars: Bars;
  s: number;
  runRateAtClose: number;
  runRateAfter: number;
  /** run-rate at close - Σ bars - run-rate after the plan. Always $0.00. */
  check: number;
}

export interface StageSummary {
  stage: Stage;
  count: number;
  s: number;
  thisYear: number;
  nextYear: number;
}

export type FlagKind = "late" | "missed" | "consent";

export interface Flag {
  kind: FlagKind;
  contract: Contract;
  /** The plan item it is about, if any. */
  item: PlanItem | null;
  commitment: Commitment;
  /** Orders flags of one kind: the larger amount first. */
  amount: number;
}

export type Issue =
  | { kind: "baseline check"; contract: Contract; item: PlanItem | null; baseline: ContractBaseline }
  | { kind: "leak"; contract: Contract; item: PlanItem; realization: Realization }
  | { kind: "known increase"; contract: Contract; increase: KnownIncrease }
  | { kind: "case order" | "signed before close" | "pays back after exit"; contract: Contract; item: PlanItem }
  | { kind: "flag"; contract: Contract; flag: Flag };

export interface NegotiationPlan {
  vendor: string;
  vendorRunRate: number;
  item: PlanItem;
  input: NegotiationInput | null;
  math: NegotiationMath | null;
  checks: NegotiationChecks | null;
  timeline: TimelineStep[];
}

export interface PlanCore {
  dates: PlanDates;
  baseline: Baseline;
  items: PlanItem[];
  commitments: Commitment[];
  knownIncreases: KnownIncrease[];
}

export interface Plan extends PlanCore {
  fund: FundInputs;
  totals: Record<Filter, Record<CaseName, Totals>>;
  stages: StageSummary[];
  value: ValueResult;
  /** Base S over run-rate at close, and over LTM EBITDA, as fractions. */
  shareOfRunRate: number;
  shareOfEbitda: number;
  thisYear: { signed: number; pipeline: number; costs: number; net: number; costItems: CostItem[] };
  belowTheLine: {
    np: number;
    ca: number;
    credits: number;
    signedWithQuotes: PlanItem[];
    pipelineCosts: number;
    pipelineCostItems: PlanItem[];
  };
  prepay: { item: PlanItem; result: PrepayResult; tenPercent: PrepayResult } | null;
  negotiations: NegotiationPlan[];
  flags: Flag[];
  issues: Issue[];
  actNext: PlanItem[];
  /** The last effective date of any counted saving. */
  allLiveBy: Date | null;
}

/** M15: computed only where a first quote is on file, at final scope. */
export function quoteResult(c: Contract, o: Opportunity, c1: number): QuoteResult | null {
  const q = o.firstQuote;
  if (!q || o.cases.base.eliminate) return null;
  const lines = termLines(c, o.cases.base);
  const c0 = r(lines.reduce((sum, l) => sum + l.q1 * l.p0, 0) + c.fee);
  const cq = r(lines.reduce((sum, l) => sum + l.q1 * (q.lines.find((x) => x.name === l.name)?.p ?? l.p0), 0) + (q.fee ?? c.fee));
  return { cq, c0, c1, np: r(cq - c1), ca: r(Math.max(0, cq - Math.max(c1, c0))) };
}

function buildItems(dates: PlanDates, baseline: Baseline): PlanItem[] {
  const asOf = dates.asOf;
  // Units each consolidation adds to a receiving line, by case.
  const addedTo = new Map<string, Record<CaseName, Record<string, number>>>();
  for (const o of OPPORTUNITIES) {
    if (!o.consolidation) continue;
    const entry = addedTo.get(o.consolidation.into) ?? { low: {}, base: {}, high: {} };
    for (const name of CASES) {
      const d = o.cases[name].addedUnits ?? 0;
      entry[name][o.consolidation.line] = (entry[name][o.consolidation.line] ?? 0) + d;
    }
    addedTo.set(o.consolidation.into, entry);
  }

  return OPPORTUNITIES.map((o): PlanItem => {
    const c = contractById(o.contractId);
    const b = baselineOf(baseline, c.id);
    const into = o.consolidation
      ? { contract: contractById(o.consolidation.into), line: o.consolidation.line, start: resolve(o.consolidation.start, asOf) }
      : null;
    const added = addedTo.get(c.id);
    const splits = {} as Record<CaseName, LeverSplit>;
    for (const name of CASES) {
      splits[name] = splitCase(c, o.cases[name], b.r0, {
        into: into ? { contract: into.contract, line: into.line } : undefined,
        addedHere: added?.[name],
      });
    }
    const s = { low: splits.low.s, base: splits.base.s, high: splits.high.s };
    const signedRecord = o.signed !== null;
    const caseOrderOk = signedRecord ? s.low === s.base && s.base === s.high : s.low <= s.base && s.base <= s.high;

    // Realization runs on the signed terms, before the stage is known.
    let real: Realization | null = null;
    if (o.signed) {
      real = realization(b.entries, b.r0, splits.base.r1, resolve(o.signed.effective, asOf), asOf);
    }
    const stage = stageOf(o, dates, b.checkExplained, real?.status === "seen");
    const signed = stage.shown === "contracted" || stage.shown === "realized";
    const counted = caseOrderOk && !stage.signedBeforeClose;

    let timing: ContractTiming | null = null;
    let notice: NoticeWindow | null = null;
    let effective: Date;
    let slipped = false;
    const approvalDays = approvalLeadDays(b.r0);
    const workDays = workLeadDays(splits.base.levers);
    let startBy: Date | null = null;
    if (signed && o.signed) {
      effective = resolve(o.signed.effective, asOf);
    } else {
      timing = contractTiming(c, asOf);
      notice = timing.window;
      effective = timing.effective;
      slipped = timing.slipped;
      startBy = startByDate(notice.lastSafe, approvalDays, workDays);
    }
    const daysLate = startBy ? Math.max(0, daysBetween(startBy, asOf)) : 0;
    const late = !signed && startBy !== null && daysBetween(startBy, asOf) > 0;

    const inYear = {
      low: inYearPair(s.low, effective, dates),
      base: inYearPair(s.base, effective, dates),
      high: inYearPair(s.high, effective, dates),
    };

    // M14 one-time costs: dated items, plus double-running for a consolidation.
    const costs: CostItem[] = o.costs.map((cost) => {
      const date = resolve(cost.date, asOf);
      return { opportunityId: o.id, kind: cost.kind, label: cost.label, amount: cost.amount, date, until: null, ...costByFiscalYear(cost.amount, date, null, dates) };
    });
    if (into && o.cases.base.addedUnits) {
      const line = into.contract.lines.find((l) => l.name === into.line);
      const lastPaid = addDays(effective, -1);
      const amount = line ? r((o.cases.base.addedUnits * line.p * monthFraction(into.start, lastPaid)) / 12) : 0;
      if (amount > 0) {
        costs.push({
          opportunityId: o.id,
          kind: "double-running",
          label: `Double-running: ${o.cases.base.addedUnits} ${line?.unit ?? "units"} on ${into.contract.title} while ${c.title} is still paid`,
          amount,
          date: into.start,
          until: lastPaid,
          ...costByFiscalYear(amount, into.start, lastPaid, dates),
        });
      }
    }
    const costTotal = r(costs.reduce((sum, x) => sum + x.amount, 0));
    let payback: number | null = null;
    let noPayback = false;
    if (costTotal > 0) {
      if (s.base <= 0) noPayback = true;
      else payback = Math.round((costTotal / (s.base / 12)) * 10 + 1e-9) / 10;
    }
    const paysBackAfterExit = (payback !== null && payback > monthFraction(effective, dates.exit)) || (costTotal > 0 && noPayback);

    return {
      o,
      contract: c,
      baseline: b,
      into,
      splits,
      s,
      caseOrderOk,
      stage,
      counted,
      signed,
      timing,
      notice,
      effective,
      slipped,
      approvalDays,
      workDays,
      startBy,
      late,
      daysLate,
      inYear,
      costs,
      costTotal,
      payback,
      noPayback,
      paysBackAfterExit,
      quote: quoteResult(c, o, splits.base.r1),
      credits: r(o.credits.reduce((sum, x) => sum + x.amount, 0)),
      realization: real,
    };
  });
}

function knownIncreasesOf(items: PlanItem[]): KnownIncrease[] {
  const out: KnownIncrease[] = [];
  for (const c of CONTRACTS) {
    if (!c.trueUp) continue;
    const t = c.trueUp;
    const line = c.lines.find((l) => l.name === t.line);
    if (!line) continue;
    const covered = items.some(
      (i) => i.counted && i.contract.id === c.id && CASES.every((n) => (termLines(c, i.o.cases[n]).find((x) => x.name === t.line)?.q1 ?? 0) >= t.deployed),
    );
    if (covered) continue;
    const exposure = trueUpExposure({ entitledQuantity: line.q, deployedQuantity: t.deployed, unitPrice: line.p });
    if (exposure.exposure_amount > 0) out.push({ contract: c, line: line.name, units: exposure.over_deployment_units, amount: exposure.exposure_amount });
  }
  return out;
}

const coreCache = new Map<string, PlanCore>();

export function planCore(asOf: Date): PlanCore {
  const key = formatDate(asOf);
  const hit = coreCache.get(key);
  if (hit) return hit;
  const dates = planDates(asOf);
  const baseline = buildBaseline(generateAp(asOf), dates);
  const items = buildItems(dates, baseline);
  const commitments: Commitment[] = baseline.contracts
    .filter((b) => !b.ended)
    .map((b) => {
      const item = items.find((i) => i.counted && i.signed && i.contract.id === b.contract.id);
      const signed: SignedChange | null =
        item && item.o.signed
          ? { effective: item.effective, r1: item.splits.base.r1, renewal: item.o.signed.renewal, termMonths: item.o.signed.termMonths }
          : null;
      return commitmentOf(b.contract, b.r0, signed, b.entries, dates);
    });
  const core: PlanCore = { dates, baseline, items, commitments, knownIncreases: knownIncreasesOf(items) };
  if (coreCache.size > 400) coreCache.clear();
  coreCache.set(key, core);
  return core;
}

/** Forgets every cached plan, so a test can change the demo data and compute again. */
export function clearPlanCache(): void {
  coreCache.clear();
}

function totalsFor(items: PlanItem[], filter: Filter, name: CaseName, runRateAtClose: number): Totals {
  const chosen = items.filter((i) => i.counted && (filter === "all" || i.signed));
  const bars = sumBars(chosen.map((i) => i.splits[name]));
  const runRateAfter = r(runRateAtClose - bars.total);
  const barSum = r(bars.eliminate + bars.addedCapacity + bars.fewerUnits + bars.addedUnits + bars.lowerRates + bars.increases);
  return { bars, s: bars.total, runRateAtClose, runRateAfter, check: r(runRateAtClose - barSum - runRateAfter) };
}

export function computePlan(asOf: Date, fund: FundInputs = DEMO_FUND_INPUTS): Plan {
  const core = planCore(asOf);
  const { dates, baseline, items, commitments, knownIncreases } = core;
  const counted = items.filter((i) => i.counted);
  const runRateAtClose = baseline.runRateAtClose;

  const totals = { all: {}, signed: {} } as Record<Filter, Record<CaseName, Totals>>;
  for (const filter of ["all", "signed"] as Filter[]) {
    for (const name of CASES) totals[filter][name] = totalsFor(items, filter, name, runRateAtClose);
  }

  const stages: StageSummary[] = STAGES.map((stage) => {
    const chosen = counted.filter((i) => i.stage.shown === stage);
    return {
      stage,
      count: chosen.length,
      s: r(chosen.reduce((sum, i) => sum + i.s.base, 0)),
      thisYear: r(chosen.reduce((sum, i) => sum + i.inYear.base.thisYear, 0)),
      nextYear: r(chosen.reduce((sum, i) => sum + i.inYear.base.nextYear, 0)),
    };
  });

  const value = valueOf(totals.signed.base.s, fund);
  const sBase = totals.all.base.s;

  const signedItems = counted.filter((i) => i.signed);
  const pipelineItems = counted.filter((i) => !i.signed);
  const costItems = counted.flatMap((i) => i.costs).filter((c) => c.thisYear !== 0);
  const thisYearSigned = r(signedItems.reduce((sum, i) => sum + i.inYear.base.thisYear, 0));
  const thisYearPipeline = r(pipelineItems.reduce((sum, i) => sum + i.inYear.base.thisYear, 0));
  const thisYearCosts = r(costItems.reduce((sum, c) => sum + c.thisYear, 0));

  const signedWithQuotes = signedItems.filter((i) => i.quote !== null);
  const pipelineCostItems = pipelineItems.filter((i) => i.costTotal > 0);

  const prepayItem = pipelineItems.find((i) => i.o.prepayOffer) ?? signedItems.find((i) => i.o.prepayOffer) ?? null;
  const prepay =
    prepayItem && prepayItem.o.prepayOffer
      ? {
          item: prepayItem,
          result: prepayTest(prepayItem.splits.base.r1, prepayItem.o.prepayOffer.years, prepayItem.o.prepayOffer.discount, fund.costOfDebt),
          tenPercent: prepayTest(prepayItem.splits.base.r1, prepayItem.o.prepayOffer.years, 0.1, fund.costOfDebt),
        }
      : null;

  // M19: vendors qualify through an open right-size or reprice whose notice falls within 365 days.
  const qualifying = pipelineItems.filter(
    (i) =>
      i.notice !== null &&
      i.notice.daysLeft >= 0 &&
      i.notice.daysLeft <= 365 &&
      i.splits.base.levers.some((l) => l === "right-size" || l === "reprice"),
  );
  const byVendor = new Map<string, PlanItem>();
  for (const i of qualifying) {
    const prior = byVendor.get(i.contract.vendor);
    if (!prior || i.s.base > prior.s.base) byVendor.set(i.contract.vendor, i);
  }
  const vendorRate = (name: string) => baseline.vendors.find((v) => v.vendor === name)?.runRate ?? 0;
  const negotiations: NegotiationPlan[] = [...byVendor.entries()]
    .sort((a, b) => vendorRate(b[0]) - vendorRate(a[0]) || b[1].s.base - a[1].s.base)
    .slice(0, 3)
    .map(([vendor, item]) => {
      const input = NEGOTIATIONS.find((n) => n.opportunityId === item.o.id) ?? null;
      const math = input
        ? negotiationMath(item.contract, item.o, input, item.baseline.r0, item.splits.base.r1, item.effective, dates, input.openingAsk)
        : null;
      const checks = input
        ? negotiationChecks(item.contract, item.o, input, item.baseline.r0, item.splits.base.r1, item.effective, dates, fund.costOfDebt)
        : null;
      const steps = item.notice && item.startBy ? timeline(item.notice.lastSafe, item.approvalDays, item.startBy, dates.asOf, input?.stepsDone ?? []) : [];
      return { vendor, vendorRunRate: vendorRate(vendor), item, input, math, checks, timeline: steps };
    });

  // Flags, by kind: a late saving whose notice is still open, a missed notice, a change of control without consent.
  const commitmentOfContract = (id: string): Commitment => {
    const found = commitments.find((m) => m.contract.id === id);
    if (!found) throw new Error(`no commitment for ${id}`);
    return found;
  };
  const flags: Flag[] = [];
  const lateOpen = pipelineItems
    .filter((i) => i.late && i.notice !== null && i.notice.status !== "missed" && !i.slipped)
    .sort((a, b) => b.s.base - a.s.base);
  for (const i of lateOpen) {
    flags.push({ kind: "late", contract: i.contract, item: i, commitment: commitmentOfContract(i.contract.id), amount: i.s.base });
  }
  for (const m of commitments.filter((x) => x.missedNotice).sort((a, b) => b.r0 - a.r0)) {
    const item = pipelineItems.find((i) => i.contract.id === m.contract.id) ?? null;
    flags.push({ kind: "missed", contract: m.contract, item, commitment: m, amount: m.r0 });
  }
  for (const m of commitments.filter((x) => x.contract.clause && !x.contract.clause.consentOnFile).sort((a, b) => b.r0 - a.r0)) {
    const item = pipelineItems.find((i) => i.contract.id === m.contract.id) ?? null;
    flags.push({ kind: "consent", contract: m.contract, item, commitment: m, amount: m.r0 });
  }

  const issues: Issue[] = [];
  for (const b of baseline.contracts) {
    if (b.checkPasses || b.checkSkipped || b.ended) continue;
    issues.push({ kind: "baseline check", contract: b.contract, item: items.find((i) => i.contract.id === b.contract.id) ?? null, baseline: b });
  }
  for (const i of counted) {
    if (i.realization?.status === "leaking") issues.push({ kind: "leak", contract: i.contract, item: i, realization: i.realization });
  }
  for (const k of knownIncreases) issues.push({ kind: "known increase", contract: k.contract, increase: k });
  for (const i of items) {
    if (!i.caseOrderOk) issues.push({ kind: "case order", contract: i.contract, item: i });
    if (i.stage.signedBeforeClose) issues.push({ kind: "signed before close", contract: i.contract, item: i });
    if (i.counted && i.paysBackAfterExit) issues.push({ kind: "pays back after exit", contract: i.contract, item: i });
  }
  for (const f of flags.slice(3)) issues.push({ kind: "flag", contract: f.contract, flag: f });

  const actNext = [...pipelineItems]
    .filter((i) => i.startBy !== null)
    .sort((a, b) => daysBetween(b.startBy as Date, a.startBy as Date) || b.s.base - a.s.base)
    .slice(0, 5);

  let allLiveBy: Date | null = null;
  for (const i of counted) {
    if (allLiveBy === null || daysBetween(allLiveBy, i.effective) > 0) allLiveBy = i.effective;
  }

  return {
    ...core,
    fund,
    totals,
    stages,
    value,
    shareOfRunRate: runRateAtClose === 0 ? 0 : sBase / runRateAtClose,
    shareOfEbitda: fund.ltmEbitda === 0 ? 0 : sBase / fund.ltmEbitda,
    thisYear: { signed: thisYearSigned, pipeline: thisYearPipeline, costs: thisYearCosts, net: r(thisYearSigned + thisYearPipeline - thisYearCosts), costItems },
    belowTheLine: {
      np: r(signedWithQuotes.reduce((sum, i) => sum + (i.quote?.np ?? 0), 0)),
      ca: r(signedWithQuotes.reduce((sum, i) => sum + (i.quote?.ca ?? 0), 0)),
      credits: r(signedItems.reduce((sum, i) => sum + i.credits, 0)),
      signedWithQuotes,
      pipelineCosts: r(pipelineCostItems.reduce((sum, i) => sum + i.costTotal, 0)),
      pipelineCostItems,
    },
    prepay,
    negotiations,
    flags,
    issues,
    actNext,
    allLiveBy,
  };
}
