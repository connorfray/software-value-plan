import { describe, expect, it } from "vitest";
import { briefModel } from "../src/ui/models/brief.ts";
import { filterToShow, listedUnder, planFromPlan, planModel, CASE_LABELS } from "../src/ui/models/plan.ts";
import { negotiationModel } from "../src/ui/models/negotiation.ts";
import { negotiationsModel } from "../src/ui/models/negotiations.ts";
import { spendModel, vendorSlug } from "../src/ui/models/spend.ts";
import { renewalsModel } from "../src/ui/models/renewals.ts";
import { methodModel } from "../src/ui/models/method.ts";
import { CASES } from "../src/demo/opportunities.ts";
import { computePlan, type Filter } from "../src/engine/plan.ts";
import { cents, money, shortMoney } from "../src/ui/text.ts";
import { textProblem } from "./banned.ts";
import { AS_OF, day, goldenPlan, stringsOf } from "./helpers.ts";

const brief = briefModel(AS_OF);

describe("the brief at Thu, Dec 17, 2026", () => {
  it("has the exact summary sentence", () => {
    expect(brief.summary).toBe(
      "Larkfield spent $3.79M on software in the year before close; the run-rate at close is $4.09M, driven by the AI assistant rollout (+$330.5K). " +
        "The plan takes out $343.4K a year ($248.0K to $419.6K), including a transcription tool the assistant already covers. " +
        "$63.0K is signed, worth $756.0K at your fund's 12.0x.",
    );
  });

  it("has the exact header", () => {
    expect(brief.header).toEqual({
      company: "Larkfield Group",
      fund: "Corrowind Capital Partners, Fund III",
      day: "Day 77 of 100",
      close: "Close Thu, Oct 1, 2026",
      ltm: "LTM Wed, Oct 1, 2025 to Wed, Sep 30, 2026",
      fiscalYear: "FY27",
    });
  });

  it("has the exact tracking line", () => {
    expect(brief.stages.tracking).toBe(
      "Ironbark Identity Guard confirmed on invoices. Wrenfield ITSM billed the old price in November: $987.50 over, ask for a credit. 3 signed changes not yet visible.",
    );
    expect(brief.stages.note).toBe("Only contracted and realized savings carry a multiple");
  });

  it("has the three flags, in order", () => {
    expect(brief.flags).toEqual([
      { title: "Ironbark Endpoint", text: "37 days past start-by, notice in 8 days.", href: "#/plan/OP-06" },
      { title: "Hollowell Managed Print", text: "Notice missed, $24,900 a year slips to Fri, Jan 21, 2028.", href: "#/plan/OP-07" },
      {
        title: "Brightwater ERP Cloud",
        text: "Change of control triggered at close, no consent on file: the vendor may reprice now. Get the written waiver in this renewal.",
        href: "#/plan/OP-02",
      },
    ]);
  });

  it("has the This fiscal year box", () => {
    expect(brief.thisYear).toEqual({
      title: "This fiscal year (FY27)",
      rows: [
        { label: "Signed, in-year", value: "$36,858.74" },
        { label: "Pipeline, in-year", value: "$18,031.79" },
        {
          label: "One-time costs dated in FY27",
          value: "-$24,000",
          note: "Starling archive export $4,000, Forms migration $18,000, double-running $2,000; the other $1,000 falls in FY28",
        },
        { label: "Net", value: "$30,890.53" },
      ],
      note: "In-year savings less one-time costs. Credits are left out.",
    });
  });

  it("orders Act next by start-by", () => {
    expect(brief.actNext.rows.map((row) => stringsOf(row.cells[0]))).toEqual([
      ["Ironbark Endpoint", "#/plan/OP-06"],
      ["Tessaly CRM", "#/plan/OP-01"],
      ["Starling Transcription", "#/plan/OP-04"],
      ["Quillstream Forms", "#/plan/OP-05"],
      ["Bellwether Statistical Desktop (Research)", "#/plan/OP-13"],
    ]);
    expect(stringsOf(brief.actNext.rows[0]?.cells[2])).toEqual(["Tue, Nov 10, 2026, 37 days late"]);
    expect(brief.liveBy).toBe("Every saving in the plan is live by Fri, Jan 21, 2028.");
  });

  it("names the known increase under the bridge, and the date at the end", () => {
    expect(brief.bridge.knownIncreases).toBe("Known increases not in the plan: $27,600 a year (Marrowstone true-up).");
    expect(brief.closing).toBe("Invented demo data. As of Thu, Dec 17, 2026. Specified and directed by Connor Fray. Code written by Claude Code.");
    expect(brief.method).toHaveLength(3);
  });
});

describe("the brief never shows an opening ask or a walk-away", () => {
  const forbidden = (asOf: Date) =>
    computePlan(asOf).negotiations.flatMap((n) => {
      const m = n.math;
      if (!m) return [];
      return [m.opening, m.walkAway].flatMap((v) => [money(v), shortMoney(v), cents(v)]);
    });

  for (const iso of ["2026-12-17", "2026-12-21", "2027-02-01"]) {
    it(`at ${iso}, in any format`, () => {
      const asOf = day(iso);
      const words = forbidden(asOf);
      expect(words.length).toBeGreaterThanOrEqual(18);
      const text = stringsOf(briefModel(asOf)).join("\n");
      for (const w of words) expect(text, w).not.toContain(w);
    });
  }

  it("while the negotiation pages do show them", () => {
    const text = stringsOf(negotiationModel(AS_OF, undefined, "tessaly")).join("\n");
    expect(text).toContain(money(140800));
    expect(text).toContain(money(171360));
  });
});

describe("every model string is plain public text", () => {
  const all = (asOf: Date): unknown[] => {
    const plan = computePlan(asOf);
    const models: unknown[] = [briefModel(asOf), negotiationsModel(asOf), renewalsModel(asOf), methodModel(asOf)];
    for (const name of CASES) {
      for (const filter of ["all", "signed"] as Filter[]) models.push(planModel(asOf, undefined, name, filter, null));
    }
    for (const i of plan.items) models.push(planModel(asOf, undefined, "base", "all", i.o.id));
    for (const slug of ["brightwater", "ostrava", "tessaly"]) {
      models.push(negotiationModel(asOf, undefined, slug));
      models.push(negotiationModel(asOf, undefined, slug, { referencePrice: 100, opening: 1 }));
    }
    models.push(spendModel(asOf, undefined, null));
    for (const v of plan.baseline.vendors) models.push(spendModel(asOf, undefined, vendorSlug(v.vendor)));
    return models;
  };

  for (const iso of ["2026-12-17", "2026-12-21"]) {
    it(`holds no dash or banned word at ${iso}`, () => {
      const strings = stringsOf(all(day(iso)));
      expect(strings.length).toBeGreaterThan(5000);
      const problems = strings.map((s) => [s, textProblem(s)]).filter(([, p]) => p !== null);
      expect(problems).toEqual([]);
    });
  }

  it("labels the cases", () => {
    expect(CASES.map((c) => CASE_LABELS[c])).toEqual(["Low", "Base", "High"]);
  });
});

describe("opening one plan item from a link", () => {
  const plan = goldenPlan();

  it("switches Signed only to All stages for an unsigned item, and keeps it for a signed one", () => {
    expect(filterToShow(plan, "signed", "OP-07")).toBe("all");
    expect(filterToShow(plan, "signed", "OP-09")).toBe("signed");
    expect(filterToShow(plan, "all", "OP-07")).toBe("all");
    expect(filterToShow(plan, "all", "OP-09")).toBe("all");
    expect(filterToShow(plan, "signed", null)).toBe("signed");
  });

  it("always lists the opened item's row, so its detail can show, under either filter on screen", () => {
    for (const onScreen of ["all", "signed"] as Filter[]) {
      for (const item of plan.items) {
        const filter = filterToShow(plan, onScreen, item.o.id);
        expect(listedUnder(filter, item)).toBe(true);
        const m = planFromPlan(plan, "base", filter, item.o.id);
        const rowIds = m.groups.flatMap((g) => g.table.rows.map((r) => r.id));
        expect(rowIds, `${item.o.id} under ${onScreen}`).toContain(`row-${item.o.id}`);
        expect(m.openId).toBe(item.o.id);
        expect(m.details.some((d) => d.id === item.o.id)).toBe(true);
      }
    }
  });
});
