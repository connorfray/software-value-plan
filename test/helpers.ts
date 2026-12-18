/**
 * Shared helpers for the tests. Not a test file itself.
 */
import { roundMoney } from "../src/lib/contract-math/math.ts";
import { dateLabel, parseDate } from "../src/engine/dates.ts";
import { clearPlanCache, computePlan, type Plan, type PlanItem } from "../src/engine/plan.ts";
import type { ContractBaseline } from "../src/engine/baseline.ts";
import type { Commitment } from "../src/engine/commitments.ts";

/** The as-of date every golden value is pinned at. */
export const AS_OF = parseDate("2026-12-17");

export const day = (iso: string): Date => parseDate(iso);
export const r = roundMoney;
export const label = (date: Date | null): string => (date ? dateLabel(date) : "none");

export function goldenPlan(): Plan {
  return computePlan(AS_OF);
}

export function itemOf(plan: Plan, id: string): PlanItem {
  const found = plan.items.find((i) => i.o.id === id);
  if (!found) throw new Error(`no plan item ${id}`);
  return found;
}

export function baselineByTitle(plan: Plan, title: string): ContractBaseline {
  const found = plan.baseline.contracts.find((b) => b.contract.title === title);
  if (!found) throw new Error(`no contract ${title}`);
  return found;
}

export function commitmentByTitle(plan: Plan, title: string): Commitment {
  const found = plan.commitments.find((m) => m.contract.title === title);
  if (!found) throw new Error(`no commitment for ${title}`);
  return found;
}

/**
 * Makes a change to the demo data, runs `run` on fresh plans, then undoes the change. `change`
 * returns its own undo. The plan cache is cleared on both sides, so no other test sees the change.
 */
export function withChange<T>(change: () => () => void, run: () => T): T {
  const undo = change();
  clearPlanCache();
  try {
    return run();
  } finally {
    undo();
    clearPlanCache();
  }
}

/** Every string inside a model, however deep. */
export function stringsOf(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value);
  else if (Array.isArray(value)) for (const v of value) stringsOf(v, out);
  else if (value && typeof value === "object") for (const v of Object.values(value)) stringsOf(v, out);
  return out;
}
