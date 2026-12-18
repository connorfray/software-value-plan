import { describe, expect, it } from "vitest";
import { valueOf } from "../src/engine/value.ts";
import { DEMO_FUND_INPUTS } from "../src/demo/fund.ts";
import { opportunity } from "../src/demo/opportunities.ts";
import { computePlan } from "../src/engine/plan.ts";
import { AS_OF, goldenPlan, withChange } from "./helpers.ts";

const plan = goldenPlan();

describe("value of signed savings", () => {
  it("values signed savings at the fund's multiple, with its range", () => {
    expect(plan.value.evBase).toBe(63000);
    expect(plan.value.multiple).toBe(12);
    expect(plan.value.ev).toBe(756000);
    expect(plan.value.sensitivity).toEqual([
      { multiple: 10, ev: 630000 },
      { multiple: 11, ev: 693000 },
      { multiple: 12, ev: 756000 },
      { multiple: 13, ev: 819000 },
      { multiple: 14, ev: 882000 },
    ]);
  });

  it("follows the fund inputs", () => {
    const v = valueOf(63000, { ...DEMO_FUND_INPUTS, multiple: 8.5, multipleLow: 8, multipleHigh: 9, multipleStep: 0.5 });
    expect(v.ev).toBe(535500);
    expect(v.sensitivity.map((x) => x.multiple)).toEqual([8, 8.5, 9]);
    expect(computePlan(AS_OF, { ...DEMO_FUND_INPUTS, multiple: 10 }).value.ev).toBe(630000);
  });
});

describe("isolation: only signed recurring savings reach EV", () => {
  const evBase = plan.value.evBase;
  const evAfter = (change: () => () => void) => withChange(change, () => computePlan(AS_OF).value.evBase);

  it("changing negotiation performance or cost avoidance leaves EV unchanged", () => {
    const o = opportunity("OP-10");
    const result = evAfter(() => {
      const saved = o.firstQuote;
      o.firstQuote = saved ? { ...saved, lines: saved.lines.map((l) => ({ ...l, p: l.p + 100 })), fee: (saved.fee ?? 0) + 5000 } : saved;
      return () => {
        o.firstQuote = saved;
      };
    });
    expect(result).toBe(evBase);
  });

  it("changing credits leaves EV unchanged", () => {
    const o = opportunity("OP-10");
    const result = evAfter(() => {
      const saved = o.credits;
      o.credits = [...saved, { kind: "service credit", label: "Extra credit", amount: 99000 }];
      return () => {
        o.credits = saved;
      };
    });
    expect(result).toBe(evBase);
  });

  it("changing one-time costs leaves EV unchanged", () => {
    const op04 = opportunity("OP-04");
    const op12 = opportunity("OP-12");
    const result = evAfter(() => {
      const saved04 = op04.costs;
      const saved12 = op12.costs;
      op04.costs = saved04.map((c) => ({ ...c, amount: c.amount * 10 }));
      op12.costs = [...saved12, { kind: "other", label: "Signed deal fee", amount: 50000, date: { day: 30 } }];
      return () => {
        op04.costs = saved04;
        op12.costs = saved12;
      };
    });
    expect(result).toBe(evBase);
  });

  it("changing any pipeline item leaves EV unchanged", () => {
    const o = opportunity("OP-01");
    const result = withChange(
      () => {
        const saved = o.cases.base;
        o.cases.base = { ...saved, lines: [{ name: "Sales", q: 500, p: 228 }] };
        return () => {
          o.cases.base = saved;
        };
      },
      () => computePlan(AS_OF),
    );
    expect(result.value.evBase).toBe(evBase);
    expect(result.totals.all.base.s).not.toBe(plan.totals.all.base.s);
  });

  it("a signed item moved back to validated drops out of EV", () => {
    const o = opportunity("OP-12");
    const result = evAfter(() => {
      const saved = o.markedStage;
      o.markedStage = "validated";
      return () => {
        o.markedStage = saved;
      };
    });
    expect(result).toBe(63000 - 23400);
  });
});
