/**
 * M12 timing and M13 in-year value. Notice dates come from the copied noticeDeadline with the
 * default rules: weekends count, holidays do not. Start-by counts back from the last safe notice
 * date by the approval lead and the work lead.
 */
import { noticeDeadline, priorBusinessDay, roundMoney as r } from "../lib/contract-math/math.ts";
import type { Contract } from "../demo/contracts.ts";
import {
  addDays,
  addMonths,
  daysBetween,
  formatDate,
  laterOf,
  monthFraction,
  nextTermEnd,
  parseDate,
  resolve,
  type PlanDates,
} from "./dates.ts";

export interface NoticeWindow {
  termEnd: Date;
  rawNotice: Date;
  lastSafe: Date;
  status: "open" | "due_today" | "missed";
  /** Days from the as-of date to the last safe notice date. */
  daysLeft: number;
}

export interface ContractTiming {
  /** The window the plan works to: the current one, or the next one when the current notice was missed. */
  window: NoticeWindow;
  /** The current window, as the contract stands. */
  current: NoticeWindow;
  /** The current notice was missed on an auto-renewing contract, so the term renews and the change slips. */
  slipped: boolean;
  /** The first day a change can take effect without a signed deal. */
  effective: Date;
}

export function noticeWindow(termEnd: Date, noticeDays: number, autoRenew: boolean, asOf: Date): NoticeWindow {
  const n = noticeDeadline({ termEndDate: formatDate(termEnd), noticePeriodDays: noticeDays, autoRenew, today: formatDate(asOf) });
  return {
    termEnd,
    rawNotice: parseDate(n.raw_deadline),
    lastSafe: parseDate(n.last_safe_notice_date),
    status: n.status,
    daysLeft: n.days_remaining_safe,
  };
}

/** Notice and effective date for a contract with no signed change. */
export function contractTiming(c: Contract, asOf: Date): ContractTiming {
  const termEnd = resolve(c.termEnd, asOf);
  const autoRenew = c.autoRenewMonths !== null;
  const current = noticeWindow(termEnd, c.noticeDays, autoRenew, asOf);
  if (current.status !== "missed" || !autoRenew) {
    return { window: current, current, slipped: false, effective: addDays(termEnd, 1) };
  }
  // The notice was missed, so the term renews. Work to the next window that is still open.
  let end = termEnd;
  let window = current;
  for (let i = 0; i < 20 && window.status === "missed"; i++) {
    end = nextTermEnd(end, c.autoRenewMonths as number);
    window = noticeWindow(end, c.noticeDays, true, asOf);
  }
  return { window, current, slipped: true, effective: addDays(end, 1) };
}

/** Approval lead by run-rate at close: up to $50,000, 5 days; up to $250,000, 15 days; above that, 30 days. */
export function approvalLeadDays(r0: number): number {
  if (r0 <= 50000) return 5;
  if (r0 <= 250000) return 15;
  return 30;
}

/** startBy = priorBusinessDay(last safe notice - approval lead - work lead). */
export function startByDate(lastSafe: Date, approvalDays: number, workDays: number): Date {
  return priorBusinessDay(addDays(lastSafe, -(approvalDays + workDays)));
}

/** In-year value: r(S × monthFraction(max(effective, FY start), FY end) / 12), or 0 when it starts after the year. */
export function inYear(s: number, effective: Date, fyStart: Date, fyEnd: Date): number {
  if (daysBetween(effective, fyEnd) < 0) return 0;
  return r((s * monthFraction(laterOf(effective, fyStart), fyEnd)) / 12);
}

export function inYearPair(s: number, effective: Date, dates: PlanDates): { thisYear: number; nextYear: number } {
  return {
    thisYear: inYear(s, effective, dates.fyStart, dates.fyEnd),
    nextYear: inYear(s, effective, dates.nextFyStart, dates.nextFyEnd),
  };
}

/** Splits a cost dated on one day, or spread over a period month by month, across fiscal years. */
export function costByFiscalYear(amount: number, start: Date, end: Date | null, dates: PlanDates): { thisYear: number; nextYear: number; later: number; earlier: number } {
  const result = { thisYear: 0, nextYear: 0, later: 0, earlier: 0 };
  const put = (date: Date, value: number) => {
    if (daysBetween(date, dates.fyStart) > 0) result.earlier = r(result.earlier + value);
    else if (daysBetween(date, dates.fyEnd) >= 0) result.thisYear = r(result.thisYear + value);
    else if (daysBetween(date, dates.nextFyEnd) >= 0) result.nextYear = r(result.nextYear + value);
    else result.later = r(result.later + value);
  };
  if (end === null) {
    put(start, amount);
    return result;
  }
  // Spread by month weight, with running totals so the parts add back to the amount.
  const total = monthFraction(start, end);
  let cumulative = 0;
  let previous = 0;
  let cursor = start;
  while (daysBetween(cursor, end) >= 0) {
    const monthLast = addDays(addMonths(new Date(Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), 1)), 1), -1);
    const to = daysBetween(end, monthLast) > 0 ? end : monthLast;
    cumulative += monthFraction(cursor, to);
    const c = daysBetween(to, end) === 0 ? r(amount) : r((amount * cumulative) / total);
    put(cursor, r(c - previous));
    previous = c;
    cursor = addDays(to, 1);
  }
  return result;
}
