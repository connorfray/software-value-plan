/**
 * M1 dates. Every date is a UTC calendar date. The copied parseDate, addDays, daysBetween and
 * formatDate do the day arithmetic; this file adds what the plan needs on top of them.
 */
import { addDays, daysBetween, formatDate, parseDate } from "../lib/contract-math/math.ts";

export { addDays, daysBetween, formatDate, parseDate };

/** A date written relative to the as-of date: n days away, or day d (or the last day) of a month n months away. */
export type RelDate = { day: number } | { month: number; d: number | "end" };

/** Today as a calendar date, read with local getters so a late evening never turns into tomorrow. */
export function localToday(now: Date = new Date()): Date {
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}

export interface AsOfChoice {
  asOf: Date;
  /** Set when the address held an as-of date that could not be used. */
  note: string | null;
  /** True when the date came from the address. */
  pinned: boolean;
}

/** Reads ?asof=YYYY-MM-DD from a query string. An invalid value is ignored with a note. */
export function readAsOf(search: string, now: Date = new Date()): AsOfChoice {
  const raw = new URLSearchParams(search).get("asof");
  if (raw === null || raw === "") return { asOf: localToday(now), note: null, pinned: false };
  try {
    return { asOf: parseDate(raw, "asof"), note: null, pinned: true };
  } catch {
    return {
      asOf: localToday(now),
      note: `The address asks for the date "${raw}", which is not a real date written as YYYY-MM-DD, so the plan uses today.`,
      pinned: false,
    };
  }
}

export function utcDate(year: number, monthIndex: number, day: number): Date {
  return new Date(Date.UTC(year, monthIndex, day));
}

/** First day of the month that is `offset` months from the date's month. */
export function monthStart(date: Date, offset = 0): Date {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth() + offset, 1);
}

/** Last day of the month that is `offset` months from the date's month. */
export function monthEnd(date: Date, offset = 0): Date {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth() + offset + 1, 0);
}

export function daysInMonth(date: Date): number {
  return monthEnd(date).getUTCDate();
}

/** A whole-number index for a calendar month, so months can be compared and subtracted. */
export function monthIndex(date: Date): number {
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

export function fromMonthIndex(index: number): Date {
  return utcDate(Math.floor(index / 12), index % 12, 1);
}

/** Turns a relative date into a calendar date. A day past the end of its month throws. */
export function resolve(rel: RelDate, asOf: Date): Date {
  if ("day" in rel) return addDays(asOf, rel.day);
  const last = monthEnd(asOf, rel.month);
  if (rel.d === "end") return last;
  if (!Number.isInteger(rel.d) || rel.d < 1 || rel.d > last.getUTCDate()) {
    throw new Error(`day ${rel.d} does not exist in ${formatDate(last).slice(0, 7)}`);
  }
  return utcDate(last.getUTCFullYear(), last.getUTCMonth(), rel.d);
}

/** The same day of the month, `months` later, held to the last day of a shorter month. */
export function addMonths(date: Date, months: number): Date {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = utcDate(year, month + 1, 0).getUTCDate();
  return utcDate(year, month, Math.min(date.getUTCDate(), lastDay));
}

/** The first day of a term `months` long that ends on `end`: a month-end term starts on the 1st. */
export function termStartFor(end: Date, months: number): Date {
  return addMonths(addDays(end, 1), -months);
}

/** The last day of the next term, `months` long, after a term that ends on `end`: a month-end term keeps ending on month ends. */
export function nextTermEnd(end: Date, months: number): Date {
  return addDays(addMonths(addDays(end, 1), months), -1);
}

/**
 * The sum, over every month that touches [a, b], of the days inside divided by the days in
 * that month. Both ends count. Zero when a is after b.
 */
export function monthFraction(a: Date, b: Date): number {
  if (daysBetween(a, b) < 0) return 0;
  let total = 0;
  for (let index = monthIndex(a); index <= monthIndex(b); index++) {
    const first = fromMonthIndex(index);
    const last = monthEnd(first);
    const from = daysBetween(first, a) > 0 ? a : first;
    const to = daysBetween(b, last) > 0 ? b : last;
    total += (daysBetween(from, to) + 1) / last.getUTCDate();
  }
  return total;
}

/** The fiscal year starts in July and is named for the year it ends in: Jul 1, 2026 opens FY27. */
export function fiscalYearOf(date: Date): number {
  return date.getUTCMonth() >= 6 ? date.getUTCFullYear() + 1 : date.getUTCFullYear();
}

export function fiscalYearStart(fiscalYear: number): Date {
  return utcDate(fiscalYear - 1, 6, 1);
}

export function fiscalYearEnd(fiscalYear: number): Date {
  return utcDate(fiscalYear, 5, 30);
}

export function fiscalYearLabel(fiscalYear: number): string {
  return `FY${String(fiscalYear % 100).padStart(2, "0")}`;
}

export function laterOf(a: Date, b: Date): Date {
  return daysBetween(a, b) > 0 ? b : a;
}

export function earlierOf(a: Date, b: Date): Date {
  return daysBetween(a, b) < 0 ? b : a;
}

export function sameDay(a: Date, b: Date): boolean {
  return daysBetween(a, b) === 0;
}

/** The fixed dates of the plan for one as-of date. */
export interface PlanDates {
  asOf: Date;
  close: Date;
  exit: Date;
  planDay: number;
  ltmStart: Date;
  ltmEnd: Date;
  /** Month index of the first and last LTM month. */
  ltmFirstMonth: number;
  ltmLastMonth: number;
  fiscalYear: number;
  fyStart: Date;
  fyEnd: Date;
  nextFiscalYear: number;
  nextFyStart: Date;
  nextFyEnd: Date;
}

export function planDates(asOf: Date): PlanDates {
  const close = resolve({ month: -2, d: 1 }, asOf);
  const exit = addMonths(close, 48);
  const ltmStart = monthStart(close, -12);
  const ltmEnd = monthEnd(close, -1);
  const fiscalYear = fiscalYearOf(asOf);
  return {
    asOf,
    close,
    exit,
    planDay: daysBetween(close, asOf),
    ltmStart,
    ltmEnd,
    ltmFirstMonth: monthIndex(ltmStart),
    ltmLastMonth: monthIndex(ltmEnd),
    fiscalYear,
    fyStart: fiscalYearStart(fiscalYear),
    fyEnd: fiscalYearEnd(fiscalYear),
    nextFiscalYear: fiscalYear + 1,
    nextFyStart: fiscalYearStart(fiscalYear + 1),
    nextFyEnd: fiscalYearEnd(fiscalYear + 1),
  };
}

const LONG = new Intl.DateTimeFormat("en-US", {
  weekday: "short",
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** "Thu, Dec 17, 2026". */
export function dateLabel(date: Date): string {
  return LONG.format(date);
}

/** "M/D/YYYY", the date format of the AP export. */
export function slashDate(date: Date): string {
  return `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()}`;
}

const MONTH_YEAR = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });

/** "Nov 2026". */
export function monthLabel(date: Date): string {
  return MONTH_YEAR.format(date);
}

const MONTH_NAME = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

/** "November". */
export function monthName(date: Date): string {
  return MONTH_NAME.format(date);
}
