/**
 * M11 realization. A signed saving counts as realized only when invoices show the new price.
 * Each closed month from the effective month to the month before as-of is checked:
 * expected = r(R1 / 12), leak = booked - expected, and the month fails if leak > max($50, 1% of expected).
 */
import { roundMoney as r } from "../lib/contract-math/math.ts";
import { bookedBetween } from "./booking.ts";
import type { LedgerEntry } from "./baseline.ts";
import { fromMonthIndex, monthIndex } from "./dates.ts";

export interface MonthCheck {
  month: Date;
  booked: number;
  expected: number;
  leak: number;
  passed: boolean;
}

export interface Realization {
  status: "not yet visible" | "leaking" | "seen";
  months: MonthCheck[];
  /** Σ of positive leaks. */
  leak: number;
  /** Σ over passing months of r((R0 - R1) / 12). */
  realizedToDate: number;
}

export function leakLimit(expected: number): number {
  return Math.max(50, 0.01 * expected);
}

export function realization(entries: LedgerEntry[], r0: number, r1: number, effective: Date, asOf: Date): Realization {
  const months: MonthCheck[] = [];
  const expected = r(r1 / 12);
  for (let m = monthIndex(effective); m <= monthIndex(asOf) - 1; m++) {
    const booked = r(entries.reduce((sum, e) => sum + bookedBetween(e.parts, m, m), 0));
    const leak = r(booked - expected);
    months.push({ month: fromMonthIndex(m), booked, expected, leak, passed: !(leak > leakLimit(expected) + 1e-9) });
  }
  const failed = months.filter((m) => !m.passed);
  const status = months.length === 0 ? "not yet visible" : failed.length > 0 ? "leaking" : "seen";
  const leak = r(months.reduce((sum, m) => (m.leak > 0 ? sum + m.leak : sum), 0));
  const perMonth = r((r0 - r1) / 12);
  const realizedToDate = r(months.filter((m) => m.passed).length * perMonth);
  return { status, months, leak, realizedToDate };
}
