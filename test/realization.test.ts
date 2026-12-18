import { describe, expect, it } from "vitest";
import { leakLimit, realization } from "../src/engine/realization.ts";
import type { LedgerEntry } from "../src/engine/baseline.ts";
import { monthIndex } from "../src/engine/dates.ts";
import { day, goldenPlan, itemOf } from "./helpers.ts";

const plan = goldenPlan();

/** A ledger entry that books `amount` into November 2026. Realization reads only the booked parts. */
const november = (amount: number) => ({ parts: [{ month: monthIndex(day("2026-11-01")), amount }] }) as unknown as LedgerEntry;
const check = (booked: number, r1: number) => realization([november(booked)], r1 + 1200, r1, day("2026-11-01"), day("2026-12-17"));

describe("realization", () => {
  it("Ironbark Identity Guard is seen on its November invoice", () => {
    const real = itemOf(plan, "OP-08").realization;
    expect(real?.status).toBe("seen");
    expect(real?.months.map((m) => [m.booked, m.expected, m.passed])).toEqual([[4466.67, 4466.67, true]]);
    expect(real?.realizedToDate).toBe(866.67);
    expect(itemOf(plan, "OP-08").stage.shown).toBe("realized");
  });

  it("Wrenfield ITSM billed the old price in November: $987.50 over", () => {
    const real = itemOf(plan, "OP-09").realization;
    expect(real?.status).toBe("leaking");
    expect(real?.months.map((m) => [m.booked, m.expected, m.leak, m.passed])).toEqual([[9875, 8887.5, 987.5, false]]);
    expect(real?.leak).toBe(987.5);
    expect(real?.realizedToDate).toBe(0);
  });

  it("signed changes that start after November are not yet visible", () => {
    const notYet = plan.items.filter((i) => i.signed && i.realization?.status === "not yet visible").map((i) => i.o.id);
    expect(notYet).toEqual(["OP-10", "OP-11", "OP-12"]);
  });

  it("allows a leak of $50 or 1% of the expected amount, whichever is larger", () => {
    expect(leakLimit(1000)).toBe(50);
    expect(leakLimit(5000)).toBe(50);
    expect(leakLimit(10000)).toBe(100);
    // Expected $1,000 a month: $50 over passes, $50.01 over fails.
    expect(check(1050, 12000).status).toBe("seen");
    expect(check(1050.01, 12000).status).toBe("leaking");
    // Expected $10,000 a month: 1% is $100.
    expect(check(10100, 120000).status).toBe("seen");
    expect(check(10100.01, 120000).status).toBe("leaking");
    expect(check(10100.01, 120000).leak).toBe(100.01);
  });

  it("counts realized savings only for months that pass", () => {
    expect(check(1000, 12000).realizedToDate).toBe(100);
    expect(check(900, 12000).realizedToDate).toBe(100);
    expect(check(2000, 12000).realizedToDate).toBe(0);
  });
});
