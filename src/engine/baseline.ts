/**
 * M2 LTM, M5 AP tie, M6 run-rate at close and Step 0, M7 baseline check.
 * LTM is the 12 full months before the close month, booked by service period from the AP export.
 */
import { roundMoney as r, roundPercent } from "../lib/contract-math/math.ts";
import type { ApLine } from "../demo/ap.ts";
import { ONE_TIME_CATEGORIES, VENDORS } from "../demo/company.ts";
import { CONTRACTS, type Contract } from "../demo/contracts.ts";
import { makeMatcher, type Attribution } from "./attribution.ts";
import { bookLine, bookedBetween, type BookedPart } from "./booking.ts";
import { daysBetween, monthIndex, resolve, type PlanDates } from "./dates.ts";
import { contractRunRate } from "./levers.ts";

export interface LedgerEntry {
  index: number;
  line: ApLine;
  attribution: Attribution;
  parts: BookedPart[];
  /** A manual journal, a negative line or a one-time spend category. */
  oneTime: boolean;
}

export type Step0Reason =
  | "ended before close"
  | "started inside the window"
  | "one-off item"
  | "not yet explained"
  | "price, quantity or timing change";

export interface ContractBaseline {
  contract: Contract;
  /** Billed until a day before close. */
  ended: boolean;
  /** First billed on or after the LTM start. */
  startedInWindow: boolean;
  r0: number;
  /** Booked inside the LTM window. */
  ltm: number;
  invoicedInWindow: number;
  oneTimeInWindow: number;
  step0: number;
  reason: Step0Reason | null;
  /** 12 × the amount booked in the last full month before close. */
  apRate: number;
  checkSkipped: boolean;
  checkPasses: boolean;
  /** (apRate - R0) / R0, in percent. Null when R0 is 0. */
  checkGapPercent: number | null;
  /** Opportunities on this contract show no higher than identified until the check passes or a note explains it. */
  checkExplained: boolean;
  entries: LedgerEntry[];
}

/** Spend with no contract behind it: unmapped names, or a vendor matched by name only. */
export interface UncontractedSpend {
  key: string;
  label: string;
  vendor: string | null;
  ltm: number;
  oneTime: number;
  /** LTM less one-time items. */
  runRate: number;
  entries: LedgerEntry[];
}

export interface VendorTotal {
  vendor: string;
  category: string;
  contracts: ContractBaseline[];
  uncontracted: UncontractedSpend | null;
  ltm: number;
  runRate: number;
  step0: number;
  howBought: string;
}

export interface OutOfScope {
  account: string;
  ltm: number;
  lines: number;
}

export interface ApTie {
  invoicedInWindow: number;
  deferredOut: number;
  releasedIn: number;
  ltmExpense: number;
  vendorTotals: number;
  unmapped: number;
  /** vendor totals + unmapped - LTM expense. Always $0.00. */
  check: number;
}

export interface Baseline {
  ledger: LedgerEntry[];
  contracts: ContractBaseline[];
  uncontracted: UncontractedSpend[];
  vendors: VendorTotal[];
  outOfScope: OutOfScope[];
  tie: ApTie;
  ltm: number;
  runRateAtClose: number;
  contractRunRate: number;
  uncontractedRunRate: number;
  /** Σ Step 0 with a reason other than "not yet explained". */
  alreadyInEffect: number;
  notYetExplained: number;
}

export function isOneTime(line: ApLine): boolean {
  return line.journalSource === "Manual Journal" || line.net < 0 || ONE_TIME_CATEGORIES.includes(line.spendCategory);
}

export function buildBaseline(ap: ApLine[], dates: PlanDates, contracts: Contract[] = CONTRACTS): Baseline {
  const matcher = makeMatcher(contracts, VENDORS);
  const first = dates.ltmFirstMonth;
  const last = dates.ltmLastMonth;
  const inWindow = (m: number) => m >= first && m <= last;

  const ledger: LedgerEntry[] = ap.map((line, index) => ({
    index,
    line,
    attribution: matcher.attribute(line),
    parts: bookLine(line),
    oneTime: isOneTime(line),
  }));

  // M5: the tie runs over in-scope lines only.
  let invoicedInWindow = 0;
  let deferredOut = 0;
  let releasedIn = 0;
  for (const e of ledger) {
    if (e.attribution.scope !== "in") continue;
    const inside = bookedBetween(e.parts, first, last);
    if (inWindow(monthIndex(e.line.accountingDate))) {
      invoicedInWindow = r(invoicedInWindow + e.line.net);
      deferredOut = r(deferredOut + r(e.line.net - inside));
    } else {
      releasedIn = r(releasedIn + inside);
    }
  }
  const ltmExpense = r(invoicedInWindow - deferredOut + releasedIn);

  const contractBaselines: ContractBaseline[] = contracts.map((c) => {
    const entries = ledger.filter((e) => e.attribution.scope === "in" && e.attribution.contractId === c.id);
    const ltm = r(entries.reduce((sum, e) => sum + bookedBetween(e.parts, first, last), 0));
    const invoiced = r(entries.reduce((sum, e) => (inWindow(monthIndex(e.line.accountingDate)) ? sum + e.line.net : sum), 0));
    const oneTimeInWindow = r(entries.reduce((sum, e) => (e.oneTime ? sum + bookedBetween(e.parts, first, last) : sum), 0));
    const ended = c.billedUntil !== null && daysBetween(resolve(c.billedUntil, dates.asOf), dates.close) > 0;
    const startedInWindow = c.billedSince !== null && daysBetween(dates.ltmStart, resolve(c.billedSince, dates.asOf)) >= 0;
    const r0 = ended ? 0 : c.usage ? r(ltm - oneTimeInWindow) : contractRunRate(c);
    const step0 = r(r0 - ltm);
    const apRate = r(12 * entries.reduce((sum, e) => sum + bookedBetween(e.parts, last, last), 0));
    const checkSkipped = c.usage;
    const checkPasses = checkSkipped || Math.abs(apRate - r0) <= 0.02 * r0 + 1e-9;
    const checkGapPercent = r0 === 0 ? null : roundPercent(((apRate - r0) / r0) * 100);
    let reason: Step0Reason | null = null;
    if (step0 !== 0) {
      if (ended) reason = "ended before close";
      else if (startedInWindow) reason = "started inside the window";
      else if (entries.some((e) => e.oneTime && bookedBetween(e.parts, first, last) !== 0)) reason = "one-off item";
      else if (!checkPasses) reason = "not yet explained";
      else reason = "price, quantity or timing change";
    }
    return {
      contract: c,
      ended,
      startedInWindow,
      r0,
      ltm,
      invoicedInWindow: invoiced,
      oneTimeInWindow,
      step0,
      reason,
      apRate,
      checkSkipped,
      checkPasses,
      checkGapPercent,
      checkExplained: checkPasses || c.baselineNote !== null,
      entries,
    };
  });

  const uncontractedMap = new Map<string, UncontractedSpend>();
  for (const e of ledger) {
    const a = e.attribution;
    if (a.scope !== "in" || a.contractId !== null) continue;
    const key = a.vendor ?? a.unmappedName ?? "Unmapped";
    const label = a.vendor ? `${a.vendor}, no contract` : (a.unmappedName ?? "Unmapped");
    const item = uncontractedMap.get(key) ?? { key, label, vendor: a.vendor, ltm: 0, oneTime: 0, runRate: 0, entries: [] };
    const inside = bookedBetween(e.parts, first, last);
    item.ltm = r(item.ltm + inside);
    if (e.oneTime) item.oneTime = r(item.oneTime + inside);
    item.entries.push(e);
    uncontractedMap.set(key, item);
  }
  const uncontracted = [...uncontractedMap.values()]
    .map((u) => ({ ...u, runRate: r(u.ltm - u.oneTime) }))
    .sort((a, b) => b.ltm - a.ltm || a.label.localeCompare(b.label));

  const vendors: VendorTotal[] = VENDORS.map((v) => {
    const own = contractBaselines.filter((b) => b.contract.vendor === v.name);
    const extra = uncontracted.find((u) => u.vendor === v.name) ?? null;
    const ltm = r(own.reduce((sum, b) => sum + b.ltm, 0) + (extra?.ltm ?? 0));
    const runRate = r(own.reduce((sum, b) => sum + b.r0, 0) + (extra?.runRate ?? 0));
    const step0 = r(own.reduce((sum, b) => sum + b.step0, 0) + (extra ? r(extra.runRate - extra.ltm) : 0));
    const ways = new Set(
      own.map((b) =>
        b.contract.billing.kind === "card" ? "card" : b.contract.reseller ? `via ${b.contract.reseller}` : "direct",
      ),
    );
    return { vendor: v.name, category: v.category, contracts: own, uncontracted: extra, ltm, runRate, step0, howBought: [...ways].sort().join(", ") };
  })
    .filter((v) => v.contracts.length > 0 || v.uncontracted)
    .sort((a, b) => b.ltm - a.ltm || a.vendor.localeCompare(b.vendor));

  const outMap = new Map<string, OutOfScope>();
  for (const e of ledger) {
    if (e.attribution.scope !== "out") continue;
    const item = outMap.get(e.attribution.account) ?? { account: e.attribution.account, ltm: 0, lines: 0 };
    item.ltm = r(item.ltm + bookedBetween(e.parts, first, last));
    item.lines += 1;
    outMap.set(e.attribution.account, item);
  }
  const outOfScope = [...outMap.values()].sort((a, b) => a.account.localeCompare(b.account));

  const vendorTotals = r(vendors.reduce((sum, v) => sum + v.ltm, 0));
  const unmapped = r(uncontracted.filter((u) => u.vendor === null).reduce((sum, u) => sum + u.ltm, 0));
  const contractRate = r(contractBaselines.reduce((sum, b) => sum + b.r0, 0));
  const uncontractedRate = r(uncontracted.reduce((sum, u) => sum + u.runRate, 0));
  const notYetExplained = r(contractBaselines.reduce((sum, b) => (b.reason === "not yet explained" ? sum + b.step0 : sum), 0));
  const allStep0 = r(
    contractBaselines.reduce((sum, b) => sum + b.step0, 0) + uncontracted.reduce((sum, u) => sum + r(u.runRate - u.ltm), 0),
  );

  return {
    ledger,
    contracts: contractBaselines,
    uncontracted,
    vendors,
    outOfScope,
    tie: {
      invoicedInWindow,
      deferredOut,
      releasedIn,
      ltmExpense,
      vendorTotals,
      unmapped,
      check: r(vendorTotals + unmapped - ltmExpense),
    },
    ltm: ltmExpense,
    runRateAtClose: r(contractRate + uncontractedRate),
    contractRunRate: contractRate,
    uncontractedRunRate: uncontractedRate,
    alreadyInEffect: r(allStep0 - notYetExplained),
    notYetExplained,
  };
}

export function baselineOf(baseline: Baseline, contractId: string): ContractBaseline {
  const found = baseline.contracts.find((b) => b.contract.id === contractId);
  if (!found) throw new Error(`no baseline for ${contractId}`);
  return found;
}
