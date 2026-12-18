/**
 * M8 lever split and M9 consolidation. A saving is split in a fixed order: eliminate, then
 * right-size at today's price, then reprice, so a unit cut is never booked as a rate win.
 */
import { roundMoney as r } from "../lib/contract-math/math.ts";
import type { Contract } from "../demo/contracts.ts";
import type { CaseName, CaseTerms, Opportunity } from "../demo/opportunities.ts";

/** A price line with today's terms (suffix 0) and the case's target terms (suffix 1). */
export interface TermLine {
  name: string;
  unit: string;
  q0: number;
  p0: number;
  q1: number;
  p1: number;
  /** Units added to this line by a consolidation into it. */
  added: number;
  /** The line is new in the target terms, so its units count as added at the target price. */
  isNew: boolean;
}

/** Run-rate at close from the contract's own terms: r(Σ q0 × p0 + F0). Usage contracts are priced elsewhere. */
export function contractRunRate(c: Contract): number {
  return r(c.lines.reduce((sum, l) => sum + l.q * l.p, 0) + c.fee);
}

/** Today's lines next to the case's target lines. Lines a case leaves out keep today's terms. */
export function termLines(c: Contract, t: CaseTerms, added: Record<string, number> = {}): TermLine[] {
  const lines: TermLine[] = c.lines.map((l) => {
    const target = t.lines?.find((x) => x.name === l.name);
    const d = added[l.name] ?? 0;
    return {
      name: l.name,
      unit: l.unit,
      q0: l.q,
      p0: l.p,
      q1: target?.q ?? l.q + d,
      p1: target?.p ?? l.p,
      added: d,
      isNew: false,
    };
  });
  for (const target of t.lines ?? []) {
    if (c.lines.some((l) => l.name === target.name)) continue;
    if (target.q === undefined || target.p === undefined) {
      throw new Error(`${c.title}: a new line ${target.name} needs units and a price`);
    }
    lines.push({ name: target.name, unit: "units", q0: 0, p0: target.p, q1: target.q, p1: target.p, added: 0, isNew: true });
  }
  return lines;
}

/** The target run-rate: r(Σ q1 × p1 + F1), or 0 when the contract is retired. */
export function targetRunRate(c: Contract, t: CaseTerms): number {
  if (t.eliminate) return 0;
  const lines = termLines(c, t);
  return r(lines.reduce((sum, l) => sum + l.q1 * l.p1, 0) + (t.fee ?? c.fee));
}

export type Lever = "eliminate" | "right-size" | "reprice" | "consolidate";

/** The bars one case adds to the bridge. Bars that lower spend are positive; added capacity, added units and increases are negative. */
export interface LeverSplit {
  eliminate: number;
  addedCapacity: number;
  fewerUnits: number;
  addedUnits: number;
  lowerRates: number;
  increases: number;
  /** Σ right-size, net. */
  rightSize: number;
  /** Reprice, net; carries any rounding cent. */
  reprice: number;
  /** The saving a year: S = start - R1. */
  s: number;
  /** R0 plus units added by a consolidation into this contract, at today's price. */
  start: number;
  r0: number;
  r1: number;
  levers: Lever[];
  /** The math per line, for the row detail. */
  steps: SplitStep[];
}

export interface SplitStep {
  lever: "eliminate" | "added capacity" | "right-size" | "reprice";
  line: string;
  units: number;
  unit: string;
  /** The price the step is valued at. */
  price: number;
  /** For a reprice step, the target price. */
  toPrice?: number;
  amount: number;
}

export interface ConsolidationTarget {
  contract: Contract;
  line: string;
}

/**
 * Splits one case into its bars.
 * - An eliminate case saves exactly R0.
 * - A consolidation retires contract A and adds d units to line L of contract B: eliminate R0_A, added capacity -r(d × p0_L).
 * - Otherwise right-size per line is r((q0 + d - q1) × p0) at today's price, R1 = r(Σ q1 × p1 + F1),
 *   and reprice = r(start - R1) - Σ right-size, so reprice carries any rounding cent.
 */
export function splitCase(
  c: Contract,
  t: CaseTerms,
  r0: number,
  options: { into?: ConsolidationTarget; addedHere?: Record<string, number> } = {},
): LeverSplit {
  const blank = { fewerUnits: 0, addedUnits: 0, lowerRates: 0, increases: 0, rightSize: 0, reprice: 0 };
  if (t.eliminate) {
    if (options.into && t.addedUnits !== undefined) {
      const line = options.into.contract.lines.find((l) => l.name === options.into?.line);
      if (!line) throw new Error(`${options.into.contract.title} has no line ${options.into.line}`);
      const addedCapacity = -r(t.addedUnits * line.p);
      return {
        ...blank,
        eliminate: r0,
        addedCapacity,
        s: r(r0 + addedCapacity),
        start: r0,
        r0,
        r1: 0,
        levers: ["consolidate"],
        steps: [
          { lever: "eliminate", line: c.title, units: 0, unit: "", price: 0, amount: r0 },
          { lever: "added capacity", line: `${options.into.contract.title}, ${line.name}`, units: t.addedUnits, unit: line.unit, price: line.p, amount: addedCapacity },
        ],
      };
    }
    return {
      ...blank,
      eliminate: r0,
      addedCapacity: 0,
      s: r0,
      start: r0,
      r0,
      r1: 0,
      levers: ["eliminate"],
      steps: [{ lever: "eliminate", line: c.title, units: 0, unit: "", price: 0, amount: r0 }],
    };
  }

  const added = options.addedHere ?? {};
  const lines = termLines(c, t, added);
  const start = r(r0 + lines.reduce((sum, l) => sum + r(l.added * l.p0), 0));
  const fee1 = t.fee ?? c.fee;
  const r1 = r(lines.reduce((sum, l) => sum + l.q1 * l.p1, 0) + fee1);
  const steps: SplitStep[] = [];

  let fewerUnits = 0;
  let addedUnits = 0;
  let rightSize = 0;
  for (const l of lines) {
    const units = l.q0 + l.added - l.q1;
    const amount = r(units * l.p0);
    if (amount === 0) continue;
    rightSize = r(rightSize + amount);
    if (amount > 0) fewerUnits = r(fewerUnits + amount);
    else addedUnits = r(addedUnits + amount);
    steps.push({ lever: "right-size", line: l.name, units, unit: l.unit, price: l.p0, amount });
  }

  const s = r(start - r1);
  const reprice = r(s - rightSize);
  let lowerRates = 0;
  let increases = 0;
  for (const l of lines) {
    const amount = r(l.q1 * (l.p0 - l.p1));
    if (amount === 0) continue;
    if (amount > 0) lowerRates = r(lowerRates + amount);
    else increases = r(increases + amount);
    steps.push({ lever: "reprice", line: l.name, units: l.q1, unit: l.unit, price: l.p0, toPrice: l.p1, amount });
  }
  const feeDelta = r(c.fee - fee1);
  if (feeDelta !== 0) {
    if (feeDelta > 0) lowerRates = r(lowerRates + feeDelta);
    else increases = r(increases + feeDelta);
    steps.push({ lever: "reprice", line: c.feeLabel, units: 0, unit: "", price: c.fee, toPrice: fee1, amount: feeDelta });
  }
  // A rounding cent between reprice and its parts goes on the larger of the two bars.
  const gap = r(reprice - (lowerRates + increases));
  if (gap !== 0) {
    if (Math.abs(lowerRates) >= Math.abs(increases)) lowerRates = r(lowerRates + gap);
    else increases = r(increases + gap);
  }

  const levers: Lever[] = [];
  if (rightSize !== 0 || fewerUnits !== 0 || addedUnits !== 0) levers.push("right-size");
  if (reprice !== 0 || lowerRates !== 0 || increases !== 0) levers.push("reprice");
  return { eliminate: 0, addedCapacity: 0, fewerUnits, addedUnits, lowerRates, increases, rightSize, reprice, s, start, r0, r1, levers, steps };
}

/** The bars of a set of splits, added up. */
export interface Bars {
  eliminate: number;
  addedCapacity: number;
  fewerUnits: number;
  addedUnits: number;
  lowerRates: number;
  increases: number;
  total: number;
}

export function sumBars(splits: LeverSplit[]): Bars {
  const bars: Bars = { eliminate: 0, addedCapacity: 0, fewerUnits: 0, addedUnits: 0, lowerRates: 0, increases: 0, total: 0 };
  for (const s of splits) {
    bars.eliminate = r(bars.eliminate + s.eliminate);
    bars.addedCapacity = r(bars.addedCapacity + s.addedCapacity);
    bars.fewerUnits = r(bars.fewerUnits + s.fewerUnits);
    bars.addedUnits = r(bars.addedUnits + s.addedUnits);
    bars.lowerRates = r(bars.lowerRates + s.lowerRates);
    bars.increases = r(bars.increases + s.increases);
    bars.total = r(bars.total + s.s);
  }
  return bars;
}

/** Work lead in days for the levers of the base case: eliminate 14, right-size 30, reprice 60, consolidate 90. */
export function workLeadDays(levers: Lever[]): number {
  const days: Record<Lever, number> = { eliminate: 14, "right-size": 30, reprice: 60, consolidate: 90 };
  return Math.max(0, ...levers.map((l) => days[l]));
}

/** The case terms of an opportunity, by case name. */
export function caseTerms(o: Opportunity, name: CaseName): CaseTerms {
  return o.cases[name];
}
