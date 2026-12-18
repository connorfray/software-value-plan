/**
 * M18 commitments, per active contract: what is locked in through the fund's exit, what cash is
 * still to pay, what runs past exit, and which decisions fall before it.
 */
import { roundMoney as r, trueUpExposure } from "../lib/contract-math/math.ts";
import type { Contract } from "../demo/contracts.ts";
import type { LedgerEntry } from "./baseline.ts";
import { addDays, addMonths, daysBetween, earlierOf, laterOf, monthFraction, nextTermEnd, resolve, type PlanDates } from "./dates.ts";
import { contractTiming, noticeWindow, type ContractTiming, type NoticeWindow } from "./timing.ts";

export interface SignedChange {
  effective: Date;
  r1: number;
  renewal: boolean;
  termMonths: number;
}

export interface ExpensePart {
  from: Date;
  to: Date;
  rate: number;
  amount: number;
}

export interface Commitment {
  contract: Contract;
  r0: number;
  rNow: number;
  signed: SignedChange | null;
  decided: boolean;
  timing: ContractTiming;
  lockedThrough: Date;
  lockedReason: "signed renewal" | "renewed after a missed notice" | "term end";
  /** Expense still to book from as-of to the earlier of locked-through and exit. */
  expenseToBook: number;
  parts: ExpensePart[];
  convenience: { earliestEnd: Date; fees: number; exitFee: number; total: number } | null;
  cashToPay: number;
  afterExit: number;
  decisions: NoticeWindow[];
  /** The first day a change can take effect, or null when the contract runs past exit. */
  canChangeAt: Date | null;
  trueUp: number;
  /** r(R_now × cap), or null when uncapped. */
  largestIncrease: number | null;
  missedNotice: boolean;
  noticeIn90: boolean;
  runsPastExit: boolean;
  usage: boolean;
}

/** The part of an AP line that books between two dates, by month weight. */
export function bookedWithin(e: LedgerEntry, from: Date, to: Date): number {
  const { serviceStart: s, serviceEnd: end, net, accountingDate } = e.line;
  if (!s || !end) return daysBetween(from, accountingDate) >= 0 && daysBetween(accountingDate, to) >= 0 ? net : 0;
  const a = laterOf(s, from);
  const b = earlierOf(end, to);
  if (daysBetween(a, b) < 0) return 0;
  const all = monthFraction(s, end);
  return all === 0 ? 0 : r((net * monthFraction(a, b)) / all);
}

export function commitmentOf(
  c: Contract,
  r0: number,
  signed: SignedChange | null,
  entries: LedgerEntry[],
  dates: PlanDates,
): Commitment {
  const { asOf, exit } = dates;
  const timing = contractTiming(c, asOf);
  const decided = signed !== null;
  const termEnd = resolve(c.termEnd, asOf);
  const autoRenew = c.autoRenewMonths !== null;

  let lockedThrough = termEnd;
  let lockedReason: Commitment["lockedReason"] = "term end";
  if (signed?.renewal) {
    lockedThrough = addDays(addMonths(signed.effective, signed.termMonths), -1);
    lockedReason = "signed renewal";
  } else if (!decided && timing.slipped) {
    lockedThrough = timing.window.termEnd;
    lockedReason = "renewed after a missed notice";
  }

  const rNow = signed && daysBetween(signed.effective, asOf) >= 0 ? signed.r1 : r0;
  const end = earlierOf(lockedThrough, exit);
  const parts: ExpensePart[] = [];
  const addPart = (from: Date, to: Date, rate: number) => {
    if (daysBetween(from, to) < 0) return;
    parts.push({ from, to, rate, amount: r((rate * monthFraction(from, to)) / 12) });
  };
  if (c.usage) {
    // Usage is billed as used, so nothing is committed.
  } else if (signed && daysBetween(asOf, signed.effective) > 0) {
    addPart(asOf, earlierOf(addDays(signed.effective, -1), end), r0);
    addPart(signed.effective, end, signed.r1);
  } else {
    addPart(asOf, end, rNow);
  }
  let expenseToBook = r(parts.reduce((sum, p) => sum + p.amount, 0));

  let convenience: Commitment["convenience"] = null;
  if (c.convenience && !c.usage) {
    const earliestEnd = addDays(asOf, c.convenience.noticeDays);
    const fees = r((rNow * monthFraction(asOf, earliestEnd)) / 12);
    const total = r(fees + c.convenience.exitFee);
    convenience = { earliestEnd, fees, exitFee: c.convenience.exitFee, total };
    if (total < expenseToBook) expenseToBook = total;
  }

  const prepaid = r(entries.reduce((sum, e) => sum + bookedWithin(e, asOf, end), 0));
  const cashToPay = c.usage ? 0 : r(Math.max(0, expenseToBook - prepaid));

  const rateAfterExit = signed && daysBetween(signed.effective, addDays(exit, 1)) >= 0 ? signed.r1 : r0;
  const afterExit = c.usage || daysBetween(exit, lockedThrough) <= 0 ? 0 : r((rateAfterExit * monthFraction(addDays(exit, 1), lockedThrough)) / 12);

  const decisions: NoticeWindow[] = [];
  if (daysBetween(lockedThrough, exit) >= 0) {
    let t = lockedThrough;
    for (let i = 0; i < 60 && daysBetween(t, exit) >= 0; i++) {
      decisions.push(noticeWindow(t, c.noticeDays, autoRenew, asOf));
      if (!autoRenew) break;
      t = nextTermEnd(t, c.autoRenewMonths as number);
    }
  }

  let canChangeAt: Date | null = addDays(lockedThrough, 1);
  if (convenience) canChangeAt = earlierOf(canChangeAt, addDays(convenience.earliestEnd, 1));
  if (daysBetween(canChangeAt, exit) < 0) canChangeAt = null;

  let trueUp = 0;
  if (c.trueUp) {
    const line = c.lines.find((l) => l.name === c.trueUp?.line);
    if (line) trueUp = trueUpExposure({ entitledQuantity: line.q, deployedQuantity: c.trueUp.deployed, unitPrice: line.p }).exposure_amount;
  }

  return {
    contract: c,
    r0,
    rNow,
    signed,
    decided,
    timing,
    lockedThrough,
    lockedReason,
    expenseToBook,
    parts,
    convenience,
    cashToPay,
    afterExit,
    decisions,
    canChangeAt,
    trueUp,
    largestIncrease: c.capPercent === null ? null : r((rNow * c.capPercent) / 100),
    missedNotice: !decided && autoRenew && timing.current.status === "missed",
    noticeIn90: !decided && autoRenew && timing.window.status !== "missed" && timing.window.daysLeft <= 90,
    runsPastExit: daysBetween(exit, lockedThrough) > 0,
    usage: c.usage,
  };
}
