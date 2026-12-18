/**
 * The plan at many as-of dates: every day from Dec 1, 2026 to Mar 31, 2027, the 1st and 15th of
 * each month to Nov 30, 2028, and Feb 29, 2028. At each date nothing throws, every identity holds,
 * LTM and S stay unchanged, and every check row is $0.00. The AP export is cached by as-of month.
 */
import { describe, expect, it } from "vitest";
import { addDays, formatDate, utcDate } from "../src/engine/dates.ts";
import { computePlan, type Filter } from "../src/engine/plan.ts";
import { CASES } from "../src/demo/opportunities.ts";
import { briefFromPlan } from "../src/ui/models/brief.ts";
import { planFromPlan } from "../src/ui/models/plan.ts";
import { negotiationFromPlan } from "../src/ui/models/negotiation.ts";
import { negotiationsFromPlan } from "../src/ui/models/negotiations.ts";
import { spendFromPlan } from "../src/ui/models/spend.ts";
import { renewalsFromPlan } from "../src/ui/models/renewals.ts";
import { methodFromPlan } from "../src/ui/models/method.ts";
import { day, r } from "./helpers.ts";

function sweepDates(): Date[] {
  const out: Date[] = [];
  for (let d = day("2026-12-01"); formatDate(d) <= "2027-03-31"; d = addDays(d, 1)) out.push(d);
  for (let y = 2027, m = 3; y * 12 + m <= 2028 * 12 + 10; m++) {
    if (m > 11) {
      m = 0;
      y++;
    }
    out.push(utcDate(y, m, 1), utcDate(y, m, 15));
  }
  out.push(day("2028-02-29"));
  return out;
}

const byMonth = new Map<string, Date[]>();
for (const d of sweepDates()) {
  const key = formatDate(d).slice(0, 7);
  byMonth.set(key, [...(byMonth.get(key) ?? []), d]);
}

function checkDate(asOf: Date): void {
  const plan = computePlan(asOf);
  const b = plan.baseline;
  const at = formatDate(asOf);

  // LTM and S stay unchanged.
  expect([at, b.ltm, b.runRateAtClose]).toEqual([at, 3785349.69, 4090296.36]);
  expect([at, plan.totals.all.low.s, plan.totals.all.base.s, plan.totals.all.high.s, plan.totals.signed.base.s]).toEqual([at, 247968, 343420, 419618, 63000]);

  // Check rows.
  expect([at, b.tie.check]).toEqual([at, 0]);
  expect(r(b.tie.invoicedInWindow - b.tie.deferredOut + b.tie.releasedIn)).toBe(b.tie.ltmExpense);
  expect(r(b.tie.vendorTotals + b.tie.unmapped)).toBe(b.ltm);
  for (const filter of ["all", "signed"] as Filter[]) {
    for (const name of CASES) {
      const t = plan.totals[filter][name];
      expect([at, filter, name, t.check]).toEqual([at, filter, name, 0]);
      expect(r(t.runRateAtClose - t.bars.total)).toBe(t.runRateAfter);
    }
  }

  // Identities.
  const step0 = r(b.contracts.reduce((s, c) => s + c.step0, 0));
  const uncontracted = r(b.uncontracted.reduce((s, u) => s + u.runRate - u.ltm, 0));
  expect(r(b.ltm + step0 + uncontracted)).toBe(b.runRateAtClose);
  for (const i of plan.items) {
    for (const name of CASES) {
      const s = i.splits[name];
      expect(r(s.eliminate + s.addedCapacity + s.rightSize + s.reprice)).toBe(s.s);
    }
  }
  expect(r(plan.stages.reduce((s, x) => s + x.s, 0))).toBe(plan.totals.all.base.s);
  expect(plan.value.ev).toBe(r(plan.fund.multiple * plan.totals.signed.base.s));
  expect(plan.thisYear.net).toBe(r(plan.thisYear.signed + plan.thisYear.pipeline - plan.thisYear.costs));

  // Every page builds, and the check rows the pages show read $0.00.
  const brief = briefFromPlan(plan);
  expect(brief.summary.length).toBeGreaterThan(100);
  for (const name of CASES) {
    for (const filter of ["all", "signed"] as Filter[]) expect(planFromPlan(plan, name, filter, null).identity).toMatch(/\(check \$0\.00\)$/);
  }
  expect(negotiationsFromPlan(plan).cards.length).toBeLessThanOrEqual(3);
  for (const n of plan.negotiations) negotiationFromPlan(plan, n, { referencePrice: 100 });
  const checkRows = [...spendFromPlan(plan, null).tie.rows, ...(spendFromPlan(plan, null).tie.foot ?? [])].filter((row) => row.class === "check-row");
  expect(checkRows.map((row) => row.cells.at(-1))).toEqual(["$0.00"]);
  renewalsFromPlan(plan);
  methodFromPlan(plan);
}

describe("the plan across as-of dates", () => {
  it("covers the dates the sweep promises", () => {
    const all = [...byMonth.values()].flat().map(formatDate).sort();
    expect(all).toHaveLength(121 + 40 + 1);
    expect(new Set(all).size).toBe(all.length);
    expect(all).toContain("2028-02-29");
    expect([all[0], all.at(-1)]).toEqual(["2026-12-01", "2028-11-15"]);
  });

  it.each([...byMonth.keys()])("holds every identity in %s", (month) => {
    for (const asOf of byMonth.get(month) ?? []) checkDate(asOf);
  }, 120000);
});
