import { describe, expect, it } from "vitest";
import { stageOf, stageRank } from "../src/engine/stages.ts";
import { planDates } from "../src/engine/dates.ts";
import { opportunity } from "../src/demo/opportunities.ts";
import { computePlan } from "../src/engine/plan.ts";
import { AS_OF, day, goldenPlan, itemOf, withChange } from "./helpers.ts";

const plan = goldenPlan();

describe("stages", () => {
  it("never shows a stage above the one an item is marked at", () => {
    for (const asOf of [AS_OF, day("2026-12-21"), day("2027-06-15"), day("2028-11-15")]) {
      for (const i of computePlan(asOf).items) expect(stageRank(i.stage.shown)).toBeLessThanOrEqual(stageRank(i.stage.marked));
    }
  });

  it("shows items below their marked stage when a gate fails", () => {
    const shownBelow = plan.items.filter((i) => i.stage.shown !== i.stage.marked).map((i) => [i.o.id, i.stage.marked, i.stage.shown]);
    expect(shownBelow).toEqual([
      ["OP-09", "realized", "contracted"],
      ["OP-14", "validated", "identified"],
    ]);
    expect(itemOf(plan, "OP-09").stage.realized[0]?.passed).toBe(false);
  });

  it("counts each stage at 2026-12-17", () => {
    expect(plan.stages.map((s) => [s.stage, s.count, s.s, s.thisYear])).toEqual([
      ["identified", 5, 133860, 0],
      ["validated", 4, 146560, 18031.79],
      ["contracted", 4, 52600, 29925.41],
      ["realized", 1, 10400, 6933.33],
    ]);
  });

  it("checks each gate on its own", () => {
    const o = opportunity("OP-12");
    const dates = planDates(AS_OF);
    expect(stageOf(o, dates, true, false).shown).toBe("contracted");
    expect(stageOf(o, dates, false, false).shown).toBe("identified");
    expect(stageOf({ ...o, markedStage: "validated" }, dates, true, true).shown).toBe("validated");
    expect(stageOf({ ...o, evidence: [] }, dates, true, true).shown).toBe("identified");
  });
});

describe("errors that leave the totals", () => {
  it("a signed date before close is an error: the item goes to Issues and out of the totals", () => {
    const o = opportunity("OP-10");
    const before = plan.totals.all.base.s;
    withChange(
      () => {
        const saved = o.signed;
        o.signed = saved ? { ...saved, date: { day: -100 } } : saved;
        return () => {
          o.signed = saved;
        };
      },
      () => {
        const p = computePlan(AS_OF);
        const i = itemOf(p, "OP-10");
        expect(i.stage.signedBeforeClose).toBe(true);
        expect(i.counted).toBe(false);
        expect(p.issues.some((x) => x.kind === "signed before close" && x.contract.id === i.contract.id)).toBe(true);
        expect(p.totals.all.base.s).toBe(before - 19000);
      },
    );
  });

  it("a bad case order goes to Issues and out of the totals", () => {
    const o = opportunity("OP-01");
    const before = plan.totals.all.base.s;
    withChange(
      () => {
        const saved = o.cases.low;
        o.cases.low = o.cases.high;
        return () => {
          o.cases.low = saved;
        };
      },
      () => {
        const p = computePlan(AS_OF);
        const i = itemOf(p, "OP-01");
        expect(i.caseOrderOk).toBe(false);
        expect(i.counted).toBe(false);
        expect(p.issues.some((x) => x.kind === "case order" && x.contract.id === i.contract.id)).toBe(true);
        expect(p.totals.all.base.s).toBe(before - 72960);
        expect(p.totals.all.base.check).toBe(0);
      },
    );
    expect(computePlan(AS_OF).totals.all.base.s).toBe(before);
  });
});
