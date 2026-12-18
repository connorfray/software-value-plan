import { describe, expect, it } from "vitest";
import { commitmentByTitle, goldenPlan, label, r } from "./helpers.ts";

const plan = goldenPlan();
const parts = (title: string) => commitmentByTitle(plan, title).parts.map((p) => [label(p.from), label(p.to), p.rate, p.amount]);

describe("commitments through exit", () => {
  it("Hollowell renewed after its missed notice and is locked through Thu, Jan 20, 2028", () => {
    const m = commitmentByTitle(plan, "Hollowell Managed Print");
    expect([label(m.lockedThrough), m.lockedReason]).toEqual(["Thu, Jan 20, 2028", "renewed after a missed notice"]);
    expect(m.missedNotice).toBe(true);
    expect(m.expenseToBook).toBe(135338.44);
    expect(parts("Hollowell Managed Print")).toEqual([["Thu, Dec 17, 2026", "Thu, Jan 20, 2028", 123700, 135338.44]]);
    expect(m.cashToPay).toBe(135338.44);
    expect(m.afterExit).toBe(0);
    expect(label(m.canChangeAt)).toBe("Fri, Jan 21, 2028");
  });

  it("Quartzline's signed renewal changes the rate on Mon, Jan 11, 2027", () => {
    const m = commitmentByTitle(plan, "Quartzline Database Enterprise");
    expect([label(m.lockedThrough), m.lockedReason]).toEqual(["Mon, Jan 10, 2028", "signed renewal"]);
    expect(m.decided).toBe(true);
    expect(parts("Quartzline Database Enterprise")).toEqual([
      ["Thu, Dec 17, 2026", "Sun, Jan 10, 2027", 164500, 11055.11],
      ["Mon, Jan 11, 2027", "Mon, Jan 10, 2028", 145500, 145500],
    ]);
    expect(m.expenseToBook).toBe(156555.11);
    expect(m.cashToPay).toBe(156555.11);
    expect(label(m.canChangeAt)).toBe("Tue, Jan 11, 2028");
  });

  it("Skerry SD-WAN runs past exit", () => {
    const m = commitmentByTitle(plan, "Skerry SD-WAN");
    expect(label(m.lockedThrough)).toBe("Fri, Jan 31, 2031");
    expect(m.runsPastExit).toBe(true);
    expect(m.afterExit).toBe(46786.29);
    expect(m.canChangeAt).toBeNull();
  });

  it("Harrowgate can end early for an exit fee", () => {
    const m = commitmentByTitle(plan, "Harrowgate Vendor Risk");
    expect(m.convenience).toEqual({ earliestEnd: m.convenience?.earliestEnd, fees: 27416.67, exitFee: 27125, total: 54541.67 });
    expect(label(m.convenience?.earliestEnd ?? null)).toBe("Wed, Mar 17, 2027");
    expect(m.cashToPay).toBe(54541.67);
    expect(label(m.canChangeAt)).toBe("Thu, Mar 18, 2027");
  });

  it("pins the totals", () => {
    const sum = (f: (m: (typeof plan.commitments)[number]) => number) => r(plan.commitments.reduce((s, m) => s + f(m), 0));
    expect(plan.commitments).toHaveLength(64);
    expect(sum((m) => m.expenseToBook)).toBe(3170706.17);
    expect(sum((m) => m.cashToPay)).toBe(1675093.53);
    expect(sum((m) => m.afterExit)).toBe(46786.29);
    expect(sum((m) => m.trueUp)).toBe(47760);
    expect(sum((m) => m.decisions.length)).toBe(235);
    expect(plan.commitments.filter((m) => m.missedNotice).map((m) => m.contract.title)).toEqual(["Hollowell Managed Print"]);
    expect(plan.commitments.filter((m) => m.noticeIn90).map((m) => m.contract.title)).toEqual([
      "Voxmere Phone",
      "Ironbark Endpoint",
      "Lumenfold Design Suite (Marketing)",
      "Marrowstone Warehouse",
      "Driftline Fleet Tracker",
      "Runehall Password Manager",
      "Tidewell Marketing Automation",
      "Starling Transcription",
    ]);
  });
});
