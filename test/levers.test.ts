import { describe, expect, it } from "vitest";
import { contractRunRate, splitCase, sumBars, workLeadDays } from "../src/engine/levers.ts";
import { CONTRACTS } from "../src/demo/contracts.ts";
import { CASES } from "../src/demo/opportunities.ts";
import { computePlan, type Filter } from "../src/engine/plan.ts";
import { AS_OF, day, goldenPlan, itemOf, r } from "./helpers.ts";

const plan = goldenPlan();

describe("the lever split", () => {
  it("eliminate + right-size + reprice = S to the cent, for every item and case", () => {
    for (const i of plan.items) {
      for (const name of CASES) {
        const s = i.splits[name];
        expect(r(s.eliminate + s.addedCapacity + s.rightSize + s.reprice)).toBe(s.s);
        expect(r(s.fewerUnits + s.addedUnits)).toBe(s.rightSize);
        expect(r(s.lowerRates + s.increases)).toBe(s.reprice);
        expect(s.s).toBe(i.s[name]);
        if (!i.o.cases[name].eliminate) expect(r(s.start - s.r1)).toBe(s.s);
      }
    }
  });

  it("the bars add up to S for each case and filter", () => {
    for (const filter of ["all", "signed"] as Filter[]) {
      for (const name of CASES) {
        const chosen = plan.items.filter((i) => i.counted && (filter === "all" || i.signed));
        const bars = sumBars(chosen.map((i) => i.splits[name]));
        expect(bars).toEqual(plan.totals[filter][name].bars);
        expect(r(bars.eliminate + bars.addedCapacity + bars.fewerUnits + bars.addedUnits + bars.lowerRates + bars.increases)).toBe(bars.total);
      }
    }
  });

  it("run-rate at close less the bars is the run-rate after the plan, for both filters and all cases", () => {
    for (const asOf of [AS_OF, day("2026-12-21"), day("2027-03-31"), day("2028-02-29")]) {
      const p = computePlan(asOf);
      for (const filter of ["all", "signed"] as Filter[]) {
        for (const name of CASES) {
          const t = p.totals[filter][name];
          expect(r(t.runRateAtClose - t.bars.total)).toBe(t.runRateAfter);
          expect(t.check).toBe(0);
        }
      }
    }
  });

  it("an odd cent lands on reprice, even when no price changes", () => {
    const base = CONTRACTS[0]!;
    const c = {
      ...base,
      lines: [
        { name: "Storage", unit: "blocks", q: 10, p: 12.125 },
        { name: "Archive", unit: "blocks", q: 10, p: 8.125 },
      ],
      fee: 0,
    };
    const r0 = contractRunRate(c);
    expect(r0).toBe(202.5);
    const split = splitCase(c, { label: "7 and 7", lines: [{ name: "Storage", q: 7 }, { name: "Archive", q: 7 }] }, r0);
    // Right-size per line: r(3 x 12.125) = 36.38 and r(3 x 8.125) = 24.38, so 60.76; S = 202.50 - 141.75 = 60.75.
    expect(split.rightSize).toBe(60.76);
    expect(split.s).toBe(60.75);
    expect(split.reprice).toBe(-0.01);
    expect(r(split.rightSize + split.reprice)).toBe(split.s);
  });

  it("an eliminate case saves exactly R0, and a consolidation nets its added capacity", () => {
    const op04 = itemOf(plan, "OP-04");
    expect(op04.splits.base).toMatchObject({ eliminate: 50400, addedCapacity: 0, rightSize: 0, reprice: 0, s: 50400, levers: ["eliminate"] });
    const op05 = itemOf(plan, "OP-05");
    expect(op05.splits.base.levers).toEqual(["consolidate"]);
    expect(r(op05.splits.base.eliminate + op05.splits.base.addedCapacity)).toBe(op05.s.base);
    expect(op05.s.base).toBe(42400);
  });

  it("work lead days follow the levers", () => {
    expect(workLeadDays(["eliminate"])).toBe(14);
    expect(workLeadDays(["right-size", "reprice"])).toBe(60);
    expect(workLeadDays(["consolidate"])).toBe(90);
    expect(workLeadDays([])).toBe(0);
  });
});

describe("one-time costs of a consolidation", () => {
  it("dates the double-running cost across its period", () => {
    const op05 = itemOf(plan, "OP-05");
    const running = op05.costs.find((c) => c.kind === "double-running");
    expect(running).toMatchObject({
      label: "Double-running: 48 creators on Glasswing Survey while Quillstream Forms is still paid",
      amount: 3000,
      thisYear: 2000,
      nextYear: 1000,
      later: 0,
      earlier: 0,
    });
    expect(op05.costTotal).toBe(21000);
    expect(op05.payback).toBe(5.9);
  });
});
