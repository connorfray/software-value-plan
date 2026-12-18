import { describe, expect, it } from "vitest";
import { bookedBetween, bookedFrom, bookLine } from "../src/engine/booking.ts";
import { addDays, monthIndex } from "../src/engine/dates.ts";
import { mulberry32 } from "../src/demo/ap.ts";
import { baselineByTitle, day, goldenPlan, r } from "./helpers.ts";

const cents = (x: number) => Math.round(x * 100);

describe("running-total booking", () => {
  it("books by days in each month, with running totals", () => {
    const parts = bookLine({ net: 1000, accountingDate: day("2027-01-15"), serviceStart: day("2027-01-15"), serviceEnd: day("2027-04-14") });
    // Weights 17/31, 1, 1, 14/30; C_i = r(A x (w_1 + ... + w_i) / sum of w); month i gets C_i - C_(i-1).
    const w = [17 / 31, 1, 1, 14 / 30];
    const total = w.reduce((a, b) => a + b, 0);
    let cum = 0;
    let previous = 0;
    const expected = w.map((x, i) => {
      cum += x;
      const c = i === w.length - 1 ? 1000 : r((1000 * cum) / total);
      const part = r(c - previous);
      previous = c;
      return part;
    });
    expect(parts.map((p) => p.amount)).toEqual(expected);
    expect(parts.map((p) => p.amount)).toEqual([181.88, 331.67, 331.67, 154.78]);
    expect(parts.map((p) => p.month)).toEqual([0, 1, 2, 3].map((k) => monthIndex(day("2027-01-01")) + k));
  });

  it("adds back to the line amount to the cent, for any period and sign", () => {
    const random = mulberry32(20261217);
    for (let n = 0; n < 2000; n++) {
      const start = addDays(day("2025-01-01"), Math.floor(random() * 1500));
      const end = addDays(start, Math.floor(random() * 1100));
      const net = r((random() - 0.2) * 250000);
      const parts = bookLine({ net, accountingDate: start, serviceStart: start, serviceEnd: end });
      expect(parts.reduce((sum, p) => sum + cents(p.amount), 0)).toBe(cents(net));
      for (const p of parts) expect(cents(p.amount) / 100).toBe(p.amount);
      expect(bookedBetween(parts, parts[0]!.month, parts[parts.length - 1]!.month)).toBe(net);
    }
  });

  it("books a line with no service dates in its accounting month", () => {
    const parts = bookLine({ net: -2400, accountingDate: day("2026-05-18"), serviceStart: null, serviceEnd: null });
    expect(parts).toEqual([{ month: monthIndex(day("2026-05-01")), amount: -2400 }]);
  });

  it("refuses a service period that ends before it starts", () => {
    expect(() => bookLine({ net: 1, accountingDate: day("2027-01-01"), serviceStart: day("2027-02-01"), serviceEnd: day("2027-01-31") })).toThrow();
  });

  it("books the share of a line from a date on", () => {
    const line = { net: 36000, accountingDate: day("2026-09-01"), serviceStart: day("2026-09-01"), serviceEnd: day("2027-08-31") };
    expect(bookedFrom(line, day("2026-09-01"))).toBe(36000);
    expect(bookedFrom(line, day("2027-03-01"))).toBe(18000);
    expect(bookedFrom(line, day("2027-09-01"))).toBe(0);
    expect(bookedFrom({ ...line, serviceStart: null, serviceEnd: null }, day("2026-10-01"))).toBe(0);
  });
});

describe("the demo ledger", () => {
  const plan = goldenPlan();

  it("books Quillstream Docs, paid before the window, into the window", () => {
    const b = baselineByTitle(plan, "Quillstream Docs Enterprise");
    expect(b.invoicedInWindow).toBe(0);
    expect(b.ltm).toBe(186400);
    expect(b.r0).toBe(186400);
    expect(b.step0).toBe(0);
  });

  it("ties LTM expense to AP, and the check row is $0.00", () => {
    const t = plan.baseline.tie;
    expect(t).toEqual({
      invoicedInWindow: 3609366.36,
      deferredOut: 1386201.66,
      releasedIn: 1562184.99,
      ltmExpense: 3785349.69,
      vendorTotals: 3776533.33,
      unmapped: 8816.36,
      check: 0,
    });
    expect(r(t.invoicedInWindow - t.deferredOut + t.releasedIn)).toBe(t.ltmExpense);
    expect(r(t.vendorTotals + t.unmapped - t.ltmExpense)).toBe(0);
    expect(plan.baseline.ltm).toBe(t.ltmExpense);
  });

  it("every in-scope ledger line books to the cent", () => {
    for (const e of plan.baseline.ledger) {
      expect(e.parts.reduce((sum, p) => sum + cents(p.amount), 0)).toBe(cents(e.line.net));
    }
  });
});
