import { describe, expect, it } from "vitest";
import { impliedReturn, prepayTest } from "../src/engine/prepay.ts";
import { goldenPlan } from "./helpers.ts";

describe("the prepayment test", () => {
  it("Brightwater, 3 years upfront at 5% off, returns 5.36% against a 9.5% cost of debt: do not prepay", () => {
    expect(prepayTest(389100, 3, 0.05, 9.5)).toEqual({
      years: 3,
      discount: 0.05,
      annual: 389100,
      cashAtSigning: 1108935,
      extraCash: 719835,
      saving: 19455,
      impliedReturn: 5.36,
      costOfDebt: 9.5,
      recommendation: "do not prepay",
    });
  });

  it("at 10% off the implied return is 11.55%, so prepay", () => {
    const t = prepayTest(389100, 3, 0.1, 9.5);
    expect(t.impliedReturn).toBe(11.55);
    expect(t.recommendation).toBe("prepay");
  });

  it("has no implied return for fewer than two years", () => {
    expect(impliedReturn(1, 0.05)).toBeNull();
    expect(impliedReturn(2.5, 0.05)).toBeNull();
    expect(impliedReturn(2, 0)).toBeCloseTo(0, 6);
  });

  it("the plan runs it on Brightwater's offer", () => {
    const p = goldenPlan().prepay;
    expect(p?.item.o.id).toBe("OP-02");
    expect(p?.result.impliedReturn).toBe(5.36);
    expect(p?.tenPercent.impliedReturn).toBe(11.55);
  });
});
