import { describe, expect, it } from "vitest";
import { referenceGap, timeline } from "../src/engine/negotiation.ts";
import type { NegotiationPlan } from "../src/engine/plan.ts";
import { day, goldenPlan, label } from "./helpers.ts";

const plan = goldenPlan();
const byVendor = (vendor: string): NegotiationPlan => {
  const found = plan.negotiations.find((n) => n.vendor === vendor);
  if (!found) throw new Error(`no negotiation with ${vendor}`);
  return found;
};
const steps = (n: NegotiationPlan) => n.timeline.map((s) => `${s.label} ${label(s.date)} ${s.status}`);

describe("the top three negotiations", () => {
  it("ranks qualifying vendors by run-rate at close", () => {
    expect(plan.negotiations.map((n) => [n.vendor, n.vendorRunRate, n.item.o.id])).toEqual([
      ["Brightwater Software", 508300, "OP-02"],
      ["Ostrava AI", 440640, "OP-03"],
      ["Tessaly", 251200, "OP-01"],
    ]);
  });

  it("Brightwater: credible leverage, walk away at the no-deal price", () => {
    const m = byVendor("Brightwater Software").math;
    expect(m).toMatchObject({
      r0: 412000,
      c0: 407000,
      cq: 435490,
      target: 389100,
      noDeal: 435490,
      walkAway: 435490,
      walkAwayBasis: "no deal",
      opening: 360000,
      orderWarning: null,
      leverage: "credible",
      switchCost: 852355.4,
    });
    // Sep 1, 2027 to exit on Oct 1, 2030: 37 whole months and 1 day of October.
    expect(m?.hold).toBeCloseTo((37 + 1 / 31) / 12, 12);
  });

  it("Ostrava: strong leverage, walk away at the cost of switching", () => {
    expect(byVendor("Ostrava AI").math).toMatchObject({
      r0: 440640,
      c0: 417600,
      cq: 432600,
      target: 402600,
      noDeal: 432600,
      noDealBasis: "No cap, so with no deal the first quote stands.",
      switchCost: 410590.81,
      walkAway: 410590.81,
      walkAwayBasis: "switch",
      opening: 373920,
      leverage: "strong",
    });
    expect(byVendor("Ostrava AI").checks?.trueUp).toEqual({ line: "Standard", units: 70, amount: 20160 });
  });

  it("Tessaly: the reduced quote fails the stay test, and the claimed discount is short", () => {
    const n = byVendor("Tessaly");
    expect(n.math).toMatchObject({ r0: 228000, c0: 163200, cq: 171360, target: 155040, walkAway: 171360, walkAwayBasis: "no deal", opening: 140800, leverage: "credible" });
    expect(n.checks?.stay).toMatchObject({ pass: false, overcharge: 14960, implied_unit_after_cut: 262, implied_unit_change_percent: 9.17 });
    expect(n.checks?.discount).toMatchObject({ effective_discount_percent: 18.97, contracted_net_price: 217.7, shortfall_per_unit: 34.3 });
  });

  it("Brightwater's term options: 3 years ends before exit, 5 years runs past it", () => {
    expect(byVendor("Brightwater Software").checks?.terms.map((t) => [t.years, t.annual, label(t.end), t.beforeExit, t.afterExit])).toEqual([
      [3, 389100, "Sat, Aug 31, 2030", true, 0],
      [5, 357972, "Tue, Aug 31, 2032", false, 685150.71],
    ]);
  });

  it("times each negotiation back from its last safe notice", () => {
    expect(steps(byVendor("Tessaly"))).toEqual([
      "Start Fri, Jan 15, 2027 upcoming",
      "Alternatives due Fri, Jan 29, 2027 upcoming",
      "First proposal Mon, Feb 15, 2027 upcoming",
      "Final offer Fri, Mar 5, 2027 upcoming",
      "Approvals Wed, Mar 17, 2027 upcoming",
      "Notice Thu, Apr 1, 2027 upcoming",
    ]);
    expect(steps(byVendor("Brightwater Software"))).toEqual([
      "Start Thu, Mar 4, 2027 upcoming",
      "Alternatives due Fri, Mar 19, 2027 upcoming",
      "First proposal Fri, Apr 2, 2027 upcoming",
      "Final offer Fri, Apr 23, 2027 upcoming",
      "Approvals Mon, May 3, 2027 upcoming",
      "Notice Wed, Jun 2, 2027 upcoming",
    ]);
    expect(steps(byVendor("Ostrava AI"))).toEqual([
      "Start Tue, Mar 2, 2027 upcoming",
      "Alternatives due Tue, Mar 16, 2027 upcoming",
      "First proposal Wed, Mar 31, 2027 upcoming",
      "Final offer Tue, Apr 20, 2027 upcoming",
      "Approvals Fri, Apr 30, 2027 upcoming",
      "Notice Mon, May 31, 2027 upcoming",
    ]);
  });

  it("marks each step done, due today, late or upcoming", () => {
    // The demo data moves with the as-of date, so this fixes Tessaly's dates and moves the as-of date instead.
    const status = (asOf: string, done: string[] = []) =>
      timeline(day("2027-04-01"), 15, day("2027-01-15"), day(asOf), done).map((s) => s.status);
    expect(status("2027-01-29")).toEqual(["late", "due today", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(status("2027-01-29", ["Start"])).toEqual(["done", "due today", "upcoming", "upcoming", "upcoming", "upcoming"]);
    expect(status("2027-04-02", ["Start", "Alternatives due"])).toEqual(["done", "done", "late", "late", "late", "late"]);
  });
});

describe("the reference price", () => {
  it("gives the gap to a price the user enters, in percent", () => {
    expect(referenceGap(240, 260)).toBe(-7.69);
    expect(referenceGap(286, 260)).toBe(10);
    expect(referenceGap(260, 260)).toBe(0);
  });

  it("gives nothing without a usable price", () => {
    expect(referenceGap(240, null)).toBeNull();
    expect(referenceGap(240, 0)).toBeNull();
    expect(referenceGap(240, -5)).toBeNull();
    expect(referenceGap(240, Number.NaN)).toBeNull();
  });
});
