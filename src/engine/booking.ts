/**
 * M3 booking. A line of amount A over the service period [s, e] books into the months it touches
 * by weight w = days inside / days in month, with running totals so the parts add back to A:
 * C_i = r(A × (w_1 + ... + w_i) / Σw), and month i gets C_i - C_(i-1).
 * A line with no service dates books in its accounting month.
 */
import { roundMoney as r } from "../lib/contract-math/math.ts";
import { daysBetween, fromMonthIndex, monthEnd, monthFraction, monthIndex } from "./dates.ts";

export interface BookedPart {
  /** Month index, as dates.monthIndex gives it. */
  month: number;
  amount: number;
}

export interface Bookable {
  net: number;
  accountingDate: Date;
  serviceStart: Date | null;
  serviceEnd: Date | null;
}

export function bookLine(line: Bookable): BookedPart[] {
  const { serviceStart: s, serviceEnd: e } = line;
  if (!s || !e) return [{ month: monthIndex(line.accountingDate), amount: line.net }];
  if (daysBetween(s, e) < 0) throw new Error("a service period cannot end before it starts");
  const weights: { month: number; w: number }[] = [];
  for (let m = monthIndex(s); m <= monthIndex(e); m++) {
    const first = fromMonthIndex(m);
    const last = monthEnd(first);
    const from = daysBetween(first, s) > 0 ? s : first;
    const to = daysBetween(e, last) > 0 ? e : last;
    weights.push({ month: m, w: (daysBetween(from, to) + 1) / last.getUTCDate() });
  }
  const total = weights.reduce((sum, x) => sum + x.w, 0);
  const parts: BookedPart[] = [];
  let cumulative = 0;
  let previous = 0;
  for (const x of weights) {
    cumulative += x.w;
    const c = x === weights[weights.length - 1] ? r(line.net) : r((line.net * cumulative) / total);
    parts.push({ month: x.month, amount: r(c - previous) });
    previous = c;
  }
  return parts;
}

/** The amount a set of parts books into months first to last, both included. */
export function bookedBetween(parts: BookedPart[], first: number, last: number): number {
  return r(parts.reduce((sum, p) => (p.month >= first && p.month <= last ? sum + p.amount : sum), 0));
}

/** The share of a line that books from a date on: r(A × monthFraction(max(s, from), e) / monthFraction(s, e)). */
export function bookedFrom(line: Bookable, from: Date): number {
  const { serviceStart: s, serviceEnd: e } = line;
  if (!s || !e) return daysBetween(from, line.accountingDate) >= 0 ? line.net : 0;
  if (daysBetween(from, e) < 0) return 0;
  const start = daysBetween(s, from) > 0 ? from : s;
  const all = monthFraction(s, e);
  return all === 0 ? 0 : r((line.net * monthFraction(start, e)) / all);
}
