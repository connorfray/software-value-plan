import { describe, expect, it } from "vitest";
import {
  addMonths,
  dateLabel,
  fiscalYearLabel,
  fiscalYearOf,
  formatDate,
  localToday,
  monthFraction,
  nextTermEnd,
  planDates,
  readAsOf,
  resolve,
  termStartFor,
} from "../src/engine/dates.ts";
import { day } from "./helpers.ts";

const iso = (date: Date) => formatDate(date);

describe("relative dates", () => {
  const asOf = day("2026-12-17");

  it("counts days from the as-of date", () => {
    expect(iso(resolve({ day: 68 }, asOf))).toBe("2027-02-23");
    expect(iso(resolve({ day: -10 }, asOf))).toBe("2026-12-07");
    expect(iso(resolve({ day: 0 }, asOf))).toBe("2026-12-17");
  });

  it("finds day d of the month n months away, and its last day with end", () => {
    expect(iso(resolve({ month: -2, d: 1 }, asOf))).toBe("2026-10-01");
    expect(iso(resolve({ month: 2, d: "end" }, asOf))).toBe("2027-02-28");
    expect(iso(resolve({ month: 14, d: "end" }, asOf))).toBe("2028-02-29");
    expect(iso(resolve({ month: -14, d: "end" }, asOf))).toBe("2025-10-31");
  });

  it("throws on a day the month does not have", () => {
    expect(() => resolve({ month: 2, d: 29 }, asOf)).toThrow("day 29 does not exist in 2027-02");
    expect(() => resolve({ month: 0, d: 0 }, asOf)).toThrow();
    expect(() => resolve({ month: 0, d: 1.5 }, asOf)).toThrow();
  });
});

describe("months", () => {
  it("addMonths holds the day to the end of a shorter month", () => {
    expect(iso(addMonths(day("2027-01-31"), 1))).toBe("2027-02-28");
    expect(iso(addMonths(day("2028-01-31"), 1))).toBe("2028-02-29");
    expect(iso(addMonths(day("2028-02-29"), 12))).toBe("2029-02-28");
    expect(iso(addMonths(day("2026-10-31"), -1))).toBe("2026-09-30");
    expect(iso(addMonths(day("2026-12-17"), 2))).toBe("2027-02-17");
  });

  it("keeps a month-end term on month ends, Feb 29 included", () => {
    expect(iso(termStartFor(day("2029-02-28"), 12))).toBe("2028-03-01");
    expect(iso(termStartFor(day("2027-02-23"), 12))).toBe("2026-02-24");
    expect(iso(termStartFor(day("2030-08-31"), 36))).toBe("2027-09-01");
    expect(iso(nextTermEnd(day("2027-02-28"), 12))).toBe("2028-02-29");
    expect(iso(nextTermEnd(day("2027-01-31"), 1))).toBe("2027-02-28");
    expect(iso(nextTermEnd(day("2027-02-28"), 1))).toBe("2027-03-31");
    expect(iso(nextTermEnd(day("2027-01-20"), 12))).toBe("2028-01-20");
  });

  it("monthFraction weighs each month by its own days, Feb 29, 2028 included", () => {
    expect(monthFraction(day("2028-02-01"), day("2028-02-29"))).toBe(1);
    expect(monthFraction(day("2028-02-15"), day("2028-02-29"))).toBeCloseTo(15 / 29, 12);
    expect(monthFraction(day("2027-02-15"), day("2027-02-28"))).toBeCloseTo(14 / 28, 12);
    expect(monthFraction(day("2026-10-01"), day("2027-09-30"))).toBeCloseTo(12, 12);
    expect(monthFraction(day("2027-02-24"), day("2028-02-23"))).toBeCloseTo(11 + 5 / 28 + 23 / 29, 12);
    expect(monthFraction(day("2027-06-01"), day("2027-06-01"))).toBeCloseTo(1 / 30, 12);
  });

  it("monthFraction is zero when a is after b", () => {
    expect(monthFraction(day("2027-01-02"), day("2027-01-01"))).toBe(0);
  });
});

describe("fiscal years and plan dates", () => {
  it("names a fiscal year for the year it ends in, starting in July", () => {
    expect(fiscalYearLabel(fiscalYearOf(day("2026-07-01")))).toBe("FY27");
    expect(fiscalYearLabel(fiscalYearOf(day("2027-06-30")))).toBe("FY27");
    expect(fiscalYearLabel(fiscalYearOf(day("2027-07-01")))).toBe("FY28");
    expect(fiscalYearLabel(fiscalYearOf(day("2026-06-30")))).toBe("FY26");
  });

  it("puts Thu, Dec 17, 2026 on plan day 77", () => {
    const p = planDates(day("2026-12-17"));
    expect(p.planDay).toBe(77);
    expect(dateLabel(p.close)).toBe("Thu, Oct 1, 2026");
    expect(dateLabel(p.exit)).toBe("Tue, Oct 1, 2030");
    expect(dateLabel(p.ltmStart)).toBe("Wed, Oct 1, 2025");
    expect(dateLabel(p.ltmEnd)).toBe("Wed, Sep 30, 2026");
    expect(fiscalYearLabel(p.fiscalYear)).toBe("FY27");
    expect(dateLabel(p.fyEnd)).toBe("Wed, Jun 30, 2027");
  });
});

describe("today and ?asof", () => {
  it("reads today with local getters, so a late evening stays today in any time zone", () => {
    expect(iso(localToday(new Date(2026, 11, 17, 23, 30)))).toBe("2026-12-17");
    expect(iso(localToday(new Date(2026, 11, 17, 0, 5)))).toBe("2026-12-17");
  });

  const now = new Date(2026, 11, 21, 9, 0);

  it("pins a valid date from the address", () => {
    const choice = readAsOf("?asof=2026-12-17", now);
    expect(iso(choice.asOf)).toBe("2026-12-17");
    expect(choice.pinned).toBe(true);
    expect(choice.note).toBeNull();
    expect(iso(readAsOf("?print=a4&asof=2028-02-29", now).asOf)).toBe("2028-02-29");
  });

  it("ignores an invalid date with a note, and uses today", () => {
    for (const raw of ["2026-02-30", "2026-13-01", "12/17/2026", "tomorrow"]) {
      const choice = readAsOf(`?asof=${encodeURIComponent(raw)}`, now);
      expect(iso(choice.asOf)).toBe("2026-12-21");
      expect(choice.pinned).toBe(false);
      expect(choice.note).toContain(`"${raw}"`);
    }
  });

  it("uses today when the address holds no date", () => {
    expect(readAsOf("", now)).toMatchObject({ pinned: false, note: null });
    expect(iso(readAsOf("?asof=", now).asOf)).toBe("2026-12-21");
  });
});
