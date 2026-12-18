import { describe, expect, it } from "vitest";
import { baselineByTitle, goldenPlan, itemOf, r } from "./helpers.ts";

const plan = goldenPlan();
const b = plan.baseline;

const STEP0: [string, number, string][] = [
  ["Ostrava Assistant Enterprise", 330480, "started inside the window"],
  ["Cinderpath Project Boards", -29150, "ended before close"],
  ["Sablepoint HRIS", 10416.67, "price, quantity or timing change"],
  ["Kestrel Backup", 2400, "one-off item"],
  ["Linden Shift Planner", -6000, "one-off item"],
  ["Aldertree Knowledge Base", -3200, "not yet explained"],
];

describe("Step 0, from LTM to run-rate at close", () => {
  it("has the six step-0 values and their reasons", () => {
    for (const [title, step0, reason] of STEP0) {
      const c = baselineByTitle(plan, title);
      expect([title, c.step0, c.reason]).toEqual([title, step0, reason]);
    }
  });

  it("every other contract is at $0.00 with no reason", () => {
    const named = new Set(STEP0.map(([title]) => title));
    const others = b.contracts.filter((c) => !named.has(c.contract.title));
    expect(others).toHaveLength(b.contracts.length - 6);
    for (const c of others) expect([c.contract.title, c.step0, c.reason]).toEqual([c.contract.title, 0, null]);
  });

  it("splits Step 0 into already in effect and not yet explained", () => {
    expect(b.alreadyInEffect).toBe(308146.67);
    expect(b.notYetExplained).toBe(-3200);
    const sum = r(b.contracts.reduce((s, c) => s + c.step0, 0));
    expect(sum).toBe(304946.67);
    const uncontractedChange = r(b.uncontracted.reduce((s, u) => s + u.runRate - u.ltm, 0));
    expect(r(b.ltm + sum + uncontractedChange)).toBe(b.runRateAtClose);
  });

  it("pins LTM and run-rate at close", () => {
    expect(b.ltm).toBe(3785349.69);
    expect(b.runRateAtClose).toBe(4090296.36);
    expect(b.contractRunRate).toBe(4081480);
    expect(b.uncontractedRunRate).toBe(8816.36);
    expect(r(b.contractRunRate + b.uncontractedRunRate)).toBe(b.runRateAtClose);
  });

  it("only Ostrava started billing inside the window, and only Cinderpath ended before close", () => {
    expect(b.contracts.filter((c) => c.startedInWindow).map((c) => c.contract.title)).toEqual(["Ostrava Assistant Enterprise"]);
    expect(b.contracts.filter((c) => c.ended).map((c) => c.contract.title)).toEqual(["Cinderpath Project Boards"]);
    expect(baselineByTitle(plan, "Cinderpath Project Boards").r0).toBe(0);
  });
});

describe("the baseline check", () => {
  it("fails for Aldertree by +5.69%, with no note, and holds OP-14 at identified", () => {
    const a = baselineByTitle(plan, "Aldertree Knowledge Base");
    expect(a.checkPasses).toBe(false);
    expect(a.checkGapPercent).toBe(5.69);
    expect(a.apRate).toBe(59400);
    expect(a.r0).toBe(56200);
    expect(a.checkExplained).toBe(false);
    const op14 = itemOf(plan, "OP-14");
    expect(op14.stage.marked).toBe("validated");
    expect(op14.stage.shown).toBe("identified");
    expect(op14.stage.validated.find((g) => g.label.startsWith("Baseline check"))?.passed).toBe(false);
  });

  it("passes or is skipped for every other contract still in force", () => {
    const failing = b.contracts.filter((c) => !c.ended && !c.checkSkipped && !c.checkPasses).map((c) => c.contract.title);
    expect(failing).toEqual(["Aldertree Knowledge Base"]);
  });

  it("passes Ironbark Endpoint at its monthly invoices", () => {
    const e = baselineByTitle(plan, "Ironbark Endpoint");
    expect(e.r0).toBe(143160);
    expect(e.apRate).toBe(143160);
    expect(e.checkPasses).toBe(true);
  });
});
