/**
 * Every golden figure of the plan at Thu, Dec 17, 2026, in one place. The other tests pin the
 * same figures where they prove a rule; this file is the list to read first.
 */
import { describe, expect, it } from "vitest";
import { percent } from "../src/ui/text.ts";
import { baselineByTitle, goldenPlan, itemOf, label, r } from "./helpers.ts";

const plan = goldenPlan();
const b = plan.baseline;

describe("golden figures at Thu, Dec 17, 2026", () => {
  it("LTM, run-rate at close and the AP tie", () => {
    expect(b.ltm).toBe(3785349.69);
    expect(b.runRateAtClose).toBe(4090296.36);
    expect(b.contractRunRate).toBe(4081480);
    expect(b.uncontractedRunRate).toBe(8816.36);
    expect(b.tie.check).toBe(0);
  });

  it("savings and value", () => {
    expect([plan.totals.all.low.s, plan.totals.all.base.s, plan.totals.all.high.s]).toEqual([247968, 343420, 419618]);
    expect(percent(plan.shareOfRunRate, 1)).toBe("8.4%");
    expect(percent(plan.shareOfEbitda, 2)).toBe("0.54%");
    expect(plan.totals.signed.base.s).toBe(63000);
    expect(plan.value.ev).toBe(756000);
    expect([plan.value.sensitivity[0]?.ev, plan.value.sensitivity.at(-1)?.ev]).toEqual([630000, 882000]);
  });

  it("base bars, all stages and signed only", () => {
    const { total: _all, ...all } = plan.totals.all.base.bars;
    expect(all).toEqual({ eliminate: 141000, addedCapacity: -35200, fewerUnits: 170700, addedUnits: -20160, lowerRates: 88730, increases: -1650 });
    const { total: _signed, ...signed } = plan.totals.signed.base.bars;
    expect(signed).toEqual({ eliminate: 0, addedCapacity: 0, fewerUnits: 22600, addedUnits: 0, lowerRates: 42050, increases: -1650 });
    expect(plan.totals.all.base.runRateAfter).toBe(3746876.36);
  });

  it("stages: count, run-rate and FY27", () => {
    expect(plan.stages.map((s) => [s.stage, s.count, s.s, s.thisYear])).toEqual([
      ["identified", 5, 133860, 0],
      ["validated", 4, 146560, 18031.79],
      ["contracted", 4, 52600, 29925.41],
      ["realized", 1, 10400, 6933.33],
    ]);
  });

  it("this fiscal year, FY27", () => {
    const { costItems, ...year } = plan.thisYear;
    expect(year).toEqual({ signed: 36858.74, pipeline: 18031.79, costs: 24000, net: 30890.53 });
    expect(costItems.map((c) => [c.label, c.thisYear, c.nextYear])).toEqual([
      ["Starling archive export", 4000, 0],
      ["Forms migration", 18000, 0],
      ["Double-running: 48 creators on Glasswing Survey while Quillstream Forms is still paid", 2000, 1000],
    ]);
  });

  it("below the line", () => {
    const btl = plan.belowTheLine;
    expect([btl.np, btl.ca, btl.credits, btl.pipelineCosts]).toEqual([52406, 22206, 29250, 25000]);
    expect(btl.signedWithQuotes.map((i) => [i.contract.title, i.quote?.np, i.quote?.ca])).toEqual([
      ["Quartzline Database Enterprise", 20050, 13250],
      ["Saffron Contact Center", 3300, 3300],
      ["Emberwick Video Hosting", 29056, 5656],
    ]);
    expect(btl.pipelineCostItems.map((i) => [i.contract.title, i.costTotal, i.payback])).toEqual([
      ["Starling Transcription", 4000, 1],
      ["Quillstream Forms", 21000, 5.9],
    ]);
  });

  it("Step 0", () => {
    const step0 = b.contracts.filter((c) => c.step0 !== 0).map((c) => [c.contract.title, c.step0, c.reason]);
    expect(step0).toEqual([
      ["Ostrava Assistant Enterprise", 330480, "started inside the window"],
      ["Kestrel Backup", 2400, "one-off item"],
      ["Sablepoint HRIS", 10416.67, "price, quantity or timing change"],
      ["Cinderpath Project Boards", -29150, "ended before close"],
      ["Aldertree Knowledge Base", -3200, "not yet explained"],
      ["Linden Shift Planner", -6000, "one-off item"],
    ]);
    expect(baselineByTitle(plan, "Aldertree Knowledge Base").checkGapPercent).toBe(5.69);
    expect(baselineByTitle(plan, "Quillstream Docs Enterprise").invoicedInWindow).toBe(0);
  });

  it("dates", () => {
    expect([label(plan.dates.close), plan.dates.planDay, label(plan.dates.exit)]).toEqual(["Thu, Oct 1, 2026", 77, "Tue, Oct 1, 2030"]);
    const op06 = itemOf(plan, "OP-06");
    expect([label(op06.notice?.lastSafe ?? null), label(op06.startBy), op06.daysLate, label(op06.effective)]).toEqual([
      "Fri, Dec 25, 2026",
      "Tue, Nov 10, 2026",
      37,
      "Wed, Feb 24, 2027",
    ]);
    const op01 = itemOf(plan, "OP-01");
    expect([label(op01.notice?.lastSafe ?? null), label(op01.startBy), label(op01.effective), op01.inYear.base.thisYear, op01.inYear.base.nextYear]).toEqual([
      "Thu, Apr 1, 2027",
      "Fri, Jan 15, 2027",
      "Tue, Jun 1, 2027",
      6080,
      72960,
    ]);
    expect(label(itemOf(plan, "OP-07").effective)).toBe("Fri, Jan 21, 2028");
    expect(plan.actNext.map((i) => i.o.id)).toEqual(["OP-06", "OP-01", "OP-04", "OP-05", "OP-13"]);
  });

  it("flags and issues", () => {
    expect(plan.flags.map((f) => [f.kind, f.contract.title, f.amount])).toEqual([
      ["late", "Ironbark Endpoint", 10200],
      ["missed", "Hollowell Managed Print", 123700],
      ["consent", "Brightwater ERP Cloud", 412000],
    ]);
    expect(plan.issues.map((i) => [i.kind, i.contract.title])).toEqual([
      ["baseline check", "Aldertree Knowledge Base"],
      ["leak", "Wrenfield ITSM"],
      ["known increase", "Marrowstone Warehouse"],
    ]);
    expect(plan.knownIncreases.map((k) => [k.contract.title, k.units, k.amount])).toEqual([["Marrowstone Warehouse", 12, 27600]]);
  });

  it("realization", () => {
    expect(itemOf(plan, "OP-08").realization).toMatchObject({ status: "seen", leak: 0, realizedToDate: 866.67 });
    expect(itemOf(plan, "OP-09").realization).toMatchObject({ status: "leaking", leak: 987.5 });
  });

  it("each item's base saving", () => {
    expect(plan.items.map((i) => [i.o.id, i.s.low, i.s.base, i.s.high])).toEqual([
      ["OP-01", 58080, 72960, 87200],
      ["OP-02", 0, 22900, 41500],
      ["OP-03", 8640, 38040, 66720],
      ["OP-04", 40800, 50400, 50400],
      ["OP-05", 39400, 42400, 44400],
      ["OP-06", 6800, 10200, 13600],
      ["OP-07", 16600, 24900, 29050],
      ["OP-08", 10400, 10400, 10400],
      ["OP-09", 11850, 11850, 11850],
      ["OP-10", 19000, 19000, 19000],
      ["OP-11", -1650, -1650, -1650],
      ["OP-12", 23400, 23400, 23400],
      ["OP-13", 11840, 13000, 15320],
      ["OP-14", 2808, 5620, 8428],
    ]);
    expect(r(plan.items.reduce((s, i) => s + i.s.base, 0))).toBe(343420);
  });
});
