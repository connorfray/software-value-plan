import { describe, expect, it } from "vitest";
import { approvalLeadDays, costByFiscalYear, inYear, startByDate } from "../src/engine/timing.ts";
import { planDates } from "../src/engine/dates.ts";
import { AS_OF, day, goldenPlan, itemOf, label } from "./helpers.ts";

const plan = goldenPlan();
const dates = planDates(AS_OF);

const GOLDEN: [string, string, string, string][] = [
  // id, start-by, last safe notice, effective
  ["OP-06", "Tue, Nov 10, 2026", "Fri, Dec 25, 2026", "Wed, Feb 24, 2027"],
  ["OP-01", "Fri, Jan 15, 2027", "Thu, Apr 1, 2027", "Tue, Jun 1, 2027"],
  ["OP-04", "Fri, Jan 29, 2027", "Mon, Mar 1, 2027", "Sat, May 1, 2027"],
  ["OP-05", "Tue, Feb 16, 2027", "Tue, Jun 1, 2027", "Sun, Aug 1, 2027"],
  ["OP-13", "Thu, Feb 25, 2027", "Mon, May 31, 2027", "Thu, Jul 1, 2027"],
  ["OP-03", "Tue, Mar 2, 2027", "Mon, May 31, 2027", "Thu, Jul 1, 2027"],
  ["OP-02", "Thu, Mar 4, 2027", "Wed, Jun 2, 2027", "Wed, Sep 1, 2027"],
  ["OP-07", "Tue, Oct 5, 2027", "Fri, Nov 19, 2027", "Fri, Jan 21, 2028"],
  ["OP-14", "Fri, May 14, 2027", "Fri, Jul 30, 2027", "Fri, Oct 1, 2027"],
];

describe("golden dates at 2026-12-17", () => {
  it("dates every open item: start-by, last safe notice and effective", () => {
    for (const [id, startBy, notice, effective] of GOLDEN) {
      const i = itemOf(plan, id);
      expect([id, label(i.startBy), label(i.notice?.lastSafe ?? null), label(i.effective)]).toEqual([id, startBy, notice, effective]);
    }
  });

  it("Ironbark Endpoint is 37 days late, with its notice 8 days away", () => {
    const i = itemOf(plan, "OP-06");
    expect(i.late).toBe(true);
    expect(i.daysLate).toBe(37);
    expect(i.notice?.daysLeft).toBe(8);
  });

  it("moves a notice that falls on a weekend back to Friday", () => {
    const hollowell = itemOf(plan, "OP-07").notice;
    expect(label(hollowell?.rawNotice ?? null)).toBe("Sun, Nov 21, 2027");
    expect(label(hollowell?.lastSafe ?? null)).toBe("Fri, Nov 19, 2027");
    const aldertree = itemOf(plan, "OP-14").notice;
    expect(label(aldertree?.rawNotice ?? null)).toBe("Sun, Aug 1, 2027");
    expect(label(aldertree?.lastSafe ?? null)).toBe("Fri, Jul 30, 2027");
  });

  it("Hollowell's notice was missed, so the saving slips a term", () => {
    const i = itemOf(plan, "OP-07");
    expect(i.slipped).toBe(true);
    expect(i.timing?.current.status).toBe("missed");
    expect(label(i.timing?.current.lastSafe ?? null)).toBe("Fri, Nov 20, 2026");
    expect(label(i.effective)).toBe("Fri, Jan 21, 2028");
    expect(i.late).toBe(false);
  });

  it("orders Act next by start-by", () => {
    expect(plan.actNext.map((i) => i.contract.title)).toEqual([
      "Ironbark Endpoint",
      "Tessaly CRM",
      "Starling Transcription",
      "Quillstream Forms",
      "Bellwether Statistical Desktop (Research)",
    ]);
  });

  it("every saving is live by Fri, Jan 21, 2028", () => {
    expect(label(plan.allLiveBy)).toBe("Fri, Jan 21, 2028");
  });
});

describe("decided contracts", () => {
  it("signed items have no notice, start-by or lateness", () => {
    const signed = plan.items.filter((i) => i.signed);
    expect(signed.map((i) => i.o.id)).toEqual(["OP-08", "OP-09", "OP-10", "OP-11", "OP-12"]);
    for (const i of signed) {
      expect(i.notice).toBeNull();
      expect(i.startBy).toBeNull();
      expect(i.late).toBe(false);
    }
  });

  it("get no notice flags", () => {
    for (const m of plan.commitments.filter((x) => x.decided)) {
      expect(m.missedNotice).toBe(false);
      expect(m.noticeIn90).toBe(false);
    }
    const signedContracts = new Set(plan.items.filter((i) => i.signed).map((i) => i.contract.id));
    for (const f of plan.flags) if (f.kind !== "consent") expect(signedContracts.has(f.contract.id)).toBe(false);
  });
});

describe("in-year value and one-time costs", () => {
  it("splits Tessaly into FY27 and FY28", () => {
    const i = itemOf(plan, "OP-01");
    expect(i.inYear.base).toEqual({ thisYear: 6080, nextYear: 72960 });
    expect(inYear(72960, day("2027-06-01"), dates.fyStart, dates.fyEnd)).toBe(6080);
    expect(inYear(72960, day("2027-07-01"), dates.fyStart, dates.fyEnd)).toBe(0);
    expect(inYear(12000, day("2026-07-01"), dates.fyStart, dates.fyEnd)).toBe(12000);
    expect(inYear(12000, day("2027-06-16"), dates.fyStart, dates.fyEnd)).toBe(500);
  });

  it("dates one-time costs into fiscal years", () => {
    expect(costByFiscalYear(4000, day("2027-04-01"), null, dates)).toEqual({ thisYear: 4000, nextYear: 0, later: 0, earlier: 0 });
    expect(costByFiscalYear(4000, day("2027-07-01"), null, dates)).toEqual({ thisYear: 0, nextYear: 4000, later: 0, earlier: 0 });
    expect(costByFiscalYear(4000, day("2028-07-01"), null, dates)).toEqual({ thisYear: 0, nextYear: 0, later: 4000, earlier: 0 });
    expect(costByFiscalYear(4000, day("2026-06-30"), null, dates)).toEqual({ thisYear: 0, nextYear: 0, later: 0, earlier: 4000 });
    expect(plan.thisYear.costItems.map((c) => [c.label, c.thisYear])).toEqual([
      ["Starling archive export", 4000],
      ["Forms migration", 18000],
      ["Double-running: 48 creators on Glasswing Survey while Quillstream Forms is still paid", 2000],
    ]);
  });

  it("counts start-by back from the last safe notice by approval and work lead", () => {
    expect(approvalLeadDays(50000)).toBe(5);
    expect(approvalLeadDays(50000.01)).toBe(15);
    expect(approvalLeadDays(250000)).toBe(15);
    expect(approvalLeadDays(250000.01)).toBe(30);
    // Thu, Apr 1, 2027 less 15 + 60 days is Sat, Jan 16, 2027, which moves back to Fri, Jan 15.
    expect(label(startByDate(day("2027-04-01"), 15, 60))).toBe("Fri, Jan 15, 2027");
  });
});
