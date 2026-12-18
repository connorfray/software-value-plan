/**
 * Copied from github.com/connorfray/sam-ask at commit 7577b07f777f7c6717d387ab520f4d0fa2f1ce28, test/math.test.ts and test/deals.test.ts.
 * MIT License, Copyright (c) 2026 Connor Fray. Ported to Vitest with node:assert/strict kept; the savings summary cases are dropped.
 */
import assert from "node:assert/strict";
import { describe, test } from "vitest";
import {
  discountVsList,
  noticeDeadline,
  parseDate,
  roundMoney,
  trueUpExposure,
  upliftCheck,
} from "../src/lib/contract-math/math.ts";
import {
  compareOptions,
  escalationSchedule,
  formatDelta,
  formatMoney,
  nteSizing,
  prorationCheck,
  stayTest,
} from "../src/lib/contract-math/deals.ts";
import { DEFAULT_RULES, type Rules } from "../src/lib/contract-math/rules.ts";

const TODAY = "2027-01-15";

function notice(termEndDate: string, noticePeriodDays: number, today = TODAY, autoRenew = true, rules?: Rules) {
  return noticeDeadline({ termEndDate, noticePeriodDays, autoRenew, today }, rules);
}

describe("notice_deadline", () => {
  test("plain case on a weekday", () => {
    const r = notice("2027-06-30", 90);
    assert.equal(r.raw_deadline, "2027-04-01");
    assert.equal(r.raw_deadline_weekday, "Thursday");
    assert.equal(r.raw_deadline_is_business_day, true);
    assert.equal(r.last_safe_notice_date, "2027-04-01");
    assert.equal(r.days_remaining_raw, 76);
    assert.equal(r.days_remaining_safe, 76);
    assert.equal(r.status, "open");
    assert.equal(r.action_needed, true);
  });

  test("leap year: deadline lands on 29 February", () => {
    const r = notice("2028-03-31", 31);
    assert.equal(r.raw_deadline, "2028-02-29");
    assert.equal(r.raw_deadline_weekday, "Tuesday");
  });

  test("non-leap year: same count lands on 28 February", () => {
    assert.equal(notice("2027-03-31", 31).raw_deadline, "2027-02-28");
  });

  test("one day before 1 March in leap, non-leap and century years", () => {
    assert.equal(notice("2028-03-01", 1).raw_deadline, "2028-02-29");
    assert.equal(notice("2027-03-01", 1).raw_deadline, "2027-02-28");
    assert.equal(notice("2100-03-01", 1).raw_deadline, "2100-02-28");
    assert.equal(notice("2000-03-01", 1, "2000-01-01").raw_deadline, "2000-02-29");
  });

  test("term ending on a leap day", () => {
    assert.equal(notice("2028-02-29", 90).raw_deadline, "2027-12-01");
  });

  test("29 February in a non-leap year is rejected", () => {
    assert.throws(() => notice("2027-02-29", 30), /not a real calendar date/);
  });

  test("Saturday deadline moves back to Friday, across a month end", () => {
    const r = notice("2027-05-31", 30);
    assert.equal(r.raw_deadline, "2027-05-01");
    assert.equal(r.raw_deadline_weekday, "Saturday");
    assert.equal(r.raw_deadline_is_business_day, false);
    assert.equal(r.last_safe_notice_date, "2027-04-30");
    assert.equal(r.last_safe_notice_weekday, "Friday");
    assert.equal(r.days_remaining_raw - r.days_remaining_safe, 1);
  });

  test("Sunday deadline moves back two days to Friday", () => {
    const r = notice("2027-09-30", 60);
    assert.equal(r.raw_deadline, "2027-08-01");
    assert.equal(r.raw_deadline_weekday, "Sunday");
    assert.equal(r.last_safe_notice_date, "2027-07-30");
    assert.equal(r.last_safe_notice_weekday, "Friday");
  });

  test("month end: 30 days before 31 March is 1 March", () => {
    assert.equal(notice("2027-03-31", 30).raw_deadline, "2027-03-01");
  });

  test("deadline in the calendar year before the term end", () => {
    const r = notice("2027-02-28", 60);
    assert.equal(r.raw_deadline, "2026-12-30");
    assert.equal(r.status, "missed");
    assert.equal(r.days_remaining_raw, -16);
    assert.equal(r.action_needed, false);
  });

  test("zero notice days: deadline is the term end date", () => {
    const r = notice("2027-07-31", 0);
    assert.equal(r.raw_deadline, "2027-07-31");
    assert.equal(r.raw_deadline_weekday, "Saturday");
    assert.equal(r.last_safe_notice_date, "2027-07-30");
  });

  test("due today when today is the last safe date", () => {
    const r = notice("2027-04-15", 90, "2027-01-15");
    assert.equal(r.raw_deadline, "2027-01-15");
    assert.equal(r.status, "due_today");
    assert.equal(r.days_remaining_safe, 0);
    assert.equal(r.action_needed, true);
  });

  test("on the weekend between the safe date and the raw deadline", () => {
    const r = notice("2027-09-30", 60, "2027-07-31");
    assert.equal(r.status, "missed");
    assert.equal(r.days_remaining_safe, -1);
    assert.equal(r.days_remaining_raw, 1);
    assert.equal(r.action_needed, true);
    assert.match(r.summary, /raw deadline 2027-08-01/);
  });

  test("no auto-renewal: nothing to stop, so no action is needed", () => {
    const r = notice("2027-12-31", 30, TODAY, false);
    assert.equal(r.raw_deadline, "2027-12-01");
    assert.equal(r.action_needed, false);
    assert.match(r.summary, /does not auto-renew/);
  });

  test("bad inputs are rejected", () => {
    assert.throws(() => notice("2027-6-30", 90), /YYYY-MM-DD/);
    assert.throws(() => notice("2027-04-31", 90), /not a real calendar date/);
    assert.throws(() => notice("2027-06-30", -1), /cannot be negative/);
    assert.throws(() => notice("2027-06-30", 1.5), /whole number/);
    assert.throws(() => notice("2027-06-30", 90, "tomorrow"), /YYYY-MM-DD/);
  });

  test("rules: a holiday on the deadline moves it back past the weekend", () => {
    const rules = { ...DEFAULT_RULES, holidays: ["2027-08-02"] };
    const r = notice("2027-10-31", 90, TODAY, true, rules);
    assert.equal(r.raw_deadline, "2027-08-02");
    assert.equal(r.raw_deadline_weekday, "Monday");
    assert.equal(r.last_safe_notice_date, "2027-07-30");
  });

  test("rules: count back from the day after the term end", () => {
    const rules: Rules = { ...DEFAULT_RULES, noticeCountsFrom: "day_after_term_end" };
    assert.equal(notice("2027-06-30", 90, TODAY, true, rules).raw_deadline, "2027-04-02");
  });

  test("rules: safety buffer days come off the deadline", () => {
    const rules = { ...DEFAULT_RULES, noticeSafetyBufferDays: 5 };
    const r = notice("2027-06-30", 90, TODAY, true, rules);
    assert.equal(r.raw_deadline, "2027-03-27");
    assert.equal(r.last_safe_notice_date, "2027-03-26");
  });
});

describe("uplift_check", () => {
  test("over the cap", () => {
    const r = upliftCheck({ currentPrice: 120000, proposedPrice: 129600, upliftCapPercent: 5 });
    assert.equal(r.allowed_max_price, 126000);
    assert.equal(r.proposed_increase_amount, 9600);
    assert.equal(r.proposed_uplift_percent, 8);
    assert.equal(r.overage_amount, 3600);
    assert.equal(r.overage_percent, 3);
    assert.equal(r.pass, false);
    assert.equal(r.status, "over_cap");
  });

  test("exactly at the cap passes", () => {
    const r = upliftCheck({ currentPrice: 47250, proposedPrice: 48667.5, upliftCapPercent: 3 });
    assert.equal(r.allowed_max_price, 48667.5);
    assert.equal(r.overage_amount, 0);
    assert.equal(r.pass, true);
    assert.equal(r.status, "at_cap");
  });

  test("one cent over the cap fails", () => {
    const r = upliftCheck({ currentPrice: 47250, proposedPrice: 48667.51, upliftCapPercent: 3 });
    assert.equal(r.overage_amount, 0.01);
    assert.equal(r.pass, false);
  });

  test("within a fractional cap", () => {
    const r = upliftCheck({ currentPrice: 65610, proposedPrice: 67245, upliftCapPercent: 2.5 });
    assert.equal(r.allowed_max_price, 67250.25);
    assert.equal(r.proposed_uplift_percent, 2.49);
    assert.equal(r.pass, true);
    assert.equal(r.status, "within_cap");
  });

  test("zero cap: any increase fails", () => {
    const r = upliftCheck({ currentPrice: 36000, proposedPrice: 36720, upliftCapPercent: 0 });
    assert.equal(r.allowed_max_price, 36000);
    assert.equal(r.overage_amount, 720);
    assert.equal(r.overage_percent, 2);
    assert.equal(r.pass, false);
  });

  test("zero cap: a flat price passes", () => {
    const r = upliftCheck({ currentPrice: 36000, proposedPrice: 36000, upliftCapPercent: 0 });
    assert.equal(r.pass, true);
    assert.equal(r.status, "at_cap");
  });

  test("no cap: passes, with no allowed maximum", () => {
    const r = upliftCheck({ currentPrice: 117000, proposedPrice: 138060, upliftCapPercent: null });
    assert.equal(r.allowed_max_price, null);
    assert.equal(r.uplift_cap_percent, null);
    assert.equal(r.proposed_uplift_percent, 18);
    assert.equal(r.overage_amount, 0);
    assert.equal(r.overage_percent, 0);
    assert.equal(r.pass, true);
    assert.equal(r.status, "no_cap");
  });

  test("a price decrease passes and shows a negative uplift", () => {
    const r = upliftCheck({ currentPrice: 153600, proposedPrice: 144000, upliftCapPercent: 5 });
    assert.equal(r.proposed_increase_amount, -9600);
    assert.equal(r.proposed_uplift_percent, -6.25);
    assert.equal(r.pass, true);
    assert.equal(r.status, "within_cap");
  });

  test("bad inputs are rejected", () => {
    assert.throws(() => upliftCheck({ currentPrice: 0, proposedPrice: 10, upliftCapPercent: 5 }), /greater than zero/);
    assert.throws(() => upliftCheck({ currentPrice: 10, proposedPrice: -1, upliftCapPercent: 5 }), /negative/);
    assert.throws(() => upliftCheck({ currentPrice: 10, proposedPrice: 11, upliftCapPercent: -5 }), /negative/);
    assert.throws(
      () => upliftCheck({ currentPrice: Number.NaN, proposedPrice: 11, upliftCapPercent: 5 }),
      /must be a number/,
    );
  });
});

describe("true_up_exposure", () => {
  test("over-deployed", () => {
    const r = trueUpExposure({ entitledQuantity: 500, deployedQuantity: 540, unitPrice: 240 });
    assert.equal(r.over_deployment_units, 40);
    assert.equal(r.exposure_amount, 9600);
    assert.equal(r.unused_units, 0);
    assert.equal(r.unused_entitlement_value, 0);
    assert.equal(r.utilization_percent, 108);
    assert.equal(r.status, "over_deployed");
  });

  test("under-deployed: shelfware value", () => {
    const r = trueUpExposure({ entitledQuantity: 800, deployedQuantity: 430, unitPrice: 192 });
    assert.equal(r.over_deployment_units, 0);
    assert.equal(r.exposure_amount, 0);
    assert.equal(r.unused_units, 370);
    assert.equal(r.unused_entitlement_value, 71040);
    assert.equal(r.utilization_percent, 53.75);
    assert.equal(r.status, "under_deployed");
  });

  test("matched", () => {
    const r = trueUpExposure({ entitledQuantity: 120, deployedQuantity: 120, unitPrice: 765 });
    assert.equal(r.exposure_amount, 0);
    assert.equal(r.unused_entitlement_value, 0);
    assert.equal(r.utilization_percent, 100);
    assert.equal(r.status, "matched");
  });

  test("nothing entitled: everything deployed is exposure", () => {
    const r = trueUpExposure({ entitledQuantity: 0, deployedQuantity: 25, unitPrice: 180 });
    assert.equal(r.over_deployment_units, 25);
    assert.equal(r.exposure_amount, 4500);
    assert.equal(r.utilization_percent, null);
  });

  test("nothing deployed: everything entitled is shelfware", () => {
    const r = trueUpExposure({ entitledQuantity: 50, deployedQuantity: 0, unitPrice: 10 });
    assert.equal(r.unused_units, 50);
    assert.equal(r.unused_entitlement_value, 500);
    assert.equal(r.utilization_percent, 0);
  });

  test("prices with cents round cleanly", () => {
    const r = trueUpExposure({ entitledQuantity: 45, deployedQuantity: 61, unitPrice: 541.2 });
    assert.equal(r.exposure_amount, 8659.2);
  });

  test("rules: true-ups charged at a premium to the contract price", () => {
    const rules = { ...DEFAULT_RULES, trueUpPriceMultiplier: 1.25 };
    const r = trueUpExposure({ entitledQuantity: 64, deployedQuantity: 80, unitPrice: 840 }, rules);
    assert.equal(r.true_up_unit_price, 1050);
    assert.equal(r.exposure_amount, 16800);
  });

  test("bad inputs are rejected", () => {
    assert.throws(() => trueUpExposure({ entitledQuantity: 1.5, deployedQuantity: 1, unitPrice: 1 }), /whole number/);
    assert.throws(() => trueUpExposure({ entitledQuantity: 1, deployedQuantity: -1, unitPrice: 1 }), /negative/);
    assert.throws(() => trueUpExposure({ entitledQuantity: 1, deployedQuantity: 1, unitPrice: -1 }), /negative/);
  });
});

describe("discount_vs_list", () => {
  test("quote falls short of the contracted discount", () => {
    const r = discountVsList({ listPrice: 300, quotedPrice: 259.2, contractedDiscountPercent: 20, quantity: 500 });
    assert.equal(r.contracted_net_price, 240);
    assert.equal(r.effective_discount_percent, 13.6);
    assert.equal(r.shortfall_percent, 6.4);
    assert.equal(r.shortfall_per_unit, 19.2);
    assert.equal(r.shortfall_total, 9600);
    assert.equal(r.pass, false);
    assert.equal(r.flag, "below_contract");
  });

  test("quote matches the contracted discount", () => {
    const r = discountVsList({ listPrice: 180, quotedPrice: 162, contractedDiscountPercent: 10 });
    assert.equal(r.effective_discount_percent, 10);
    assert.equal(r.shortfall_percent, 0);
    assert.equal(r.shortfall_total, 0);
    assert.equal(r.quantity, 1);
    assert.equal(r.pass, true);
    assert.equal(r.flag, "meets_contract");
  });

  test("quote is better than the contracted discount", () => {
    const r = discountVsList({ listPrice: 240, quotedPrice: 180, contractedDiscountPercent: 20 });
    assert.equal(r.effective_discount_percent, 25);
    assert.equal(r.shortfall_percent, 0);
    assert.equal(r.pass, true);
    assert.equal(r.flag, "better_than_contract");
  });

  test("quote above list price gives a negative effective discount", () => {
    const r = discountVsList({ listPrice: 60, quotedPrice: 66, contractedDiscountPercent: 0, quantity: 1000 });
    assert.equal(r.effective_discount_percent, -10);
    assert.equal(r.shortfall_percent, 10);
    assert.equal(r.shortfall_per_unit, 6);
    assert.equal(r.shortfall_total, 6000);
    assert.equal(r.pass, false);
    assert.equal(r.flag, "above_list");
  });

  test("zero contracted discount: paying list price passes", () => {
    const r = discountVsList({ listPrice: 60, quotedPrice: 60, contractedDiscountPercent: 0 });
    assert.equal(r.pass, true);
    assert.equal(r.flag, "meets_contract");
  });

  test("full discount: a free unit passes", () => {
    const r = discountVsList({ listPrice: 100, quotedPrice: 0, contractedDiscountPercent: 100 });
    assert.equal(r.contracted_net_price, 0);
    assert.equal(r.effective_discount_percent, 100);
    assert.equal(r.pass, true);
  });

  test("net price is rounded to cents before comparing", () => {
    // 49.99 less 12.5% is 43.74125, which is 43.74 in cents.
    const r = discountVsList({ listPrice: 49.99, quotedPrice: 43.74, contractedDiscountPercent: 12.5 });
    assert.equal(r.contracted_net_price, 43.74);
    assert.equal(r.pass, true);
    assert.equal(r.flag, "meets_contract");
    const over = discountVsList({ listPrice: 49.99, quotedPrice: 43.75, contractedDiscountPercent: 12.5 });
    assert.equal(over.shortfall_per_unit, 0.01);
    assert.equal(over.pass, false);
  });

  test("bad inputs are rejected", () => {
    assert.throws(
      () => discountVsList({ listPrice: 0, quotedPrice: 1, contractedDiscountPercent: 10 }),
      /greater than zero/,
    );
    assert.throws(
      () => discountVsList({ listPrice: 10, quotedPrice: 1, contractedDiscountPercent: 101 }),
      /more than 100/,
    );
    assert.throws(
      () => discountVsList({ listPrice: 10, quotedPrice: -1, contractedDiscountPercent: 10 }),
      /negative/,
    );
    assert.throws(
      () => discountVsList({ listPrice: 10, quotedPrice: 1, contractedDiscountPercent: 10, quantity: 2.5 }),
      /whole number/,
    );
  });
});

describe("helpers", () => {
  test("roundMoney rounds halves away from zero and avoids float drift", () => {
    assert.equal(roundMoney(1.005), 1.01);
    assert.equal(roundMoney(0.1 + 0.2), 0.3);
    assert.equal(roundMoney(-2.345), -2.35);
    assert.equal(Object.is(roundMoney(-0.001), 0), true);
  });

  test("parseDate accepts real dates only", () => {
    assert.equal(parseDate("2028-02-29").toISOString().slice(0, 10), "2028-02-29");
    assert.throws(() => parseDate("2027-13-01"), /not a real calendar date/);
    assert.throws(() => parseDate("27-01-01"), /YYYY-MM-DD/);
  });
});

const option = (r: ReturnType<typeof compareOptions>, label: string) => {
  const found = r.options.find((o) => o.label === label);
  assert.ok(found, `option ${label} is in the result`);
  return found;
};

describe("compare_options", () => {
  // Golden case A: three-option renewal for 400 seats paid at $84,000 a year.
  const a = compareOptions({
    asOf: "2027-01-15",
    baseline: { label: "FY27 paid", annual: 84000, quantity: 400, source: "[Order Form 2026 p.1]" },
    options: [
      { label: "1-year", annual: 88200, termYears: 1, quantity: 400, source: "[Quote LQ-1101 p.1]" },
      { label: "3-year", annual: 86520, termYears: 3, quantity: 400, printedTotal: 259560, source: "[Quote LQ-1102 p.1]" },
      { label: "5-year", annual: 85680, termYears: 5, quantity: 400, source: "[Quote LQ-1103 p.1]" },
    ],
  });

  test("golden A: year-one deltas, totals and unit prices", () => {
    assert.equal(a.baseline.unit_price, 210);
    const one = option(a, "1-year");
    const three = option(a, "3-year");
    const five = option(a, "5-year");
    assert.deepEqual([one.delta_vs_baseline, one.delta_vs_baseline_percent], [4200, 5]);
    assert.deepEqual([three.delta_vs_baseline, three.delta_vs_baseline_percent], [2520, 3]);
    assert.deepEqual([five.delta_vs_baseline, five.delta_vs_baseline_percent], [1680, 2]);
    assert.equal(three.term_total, 259560);
    assert.equal(five.term_total, 428400);
    assert.deepEqual([one.unit_price, three.unit_price, five.unit_price], [220.5, 216.3, 214.2]);
    assert.equal(three.unit_change_percent, 3);
    assert.equal(three.reduction_penalty, false);
  });

  test("golden A: the printed 3-year total recomputes; no printed total gives null", () => {
    assert.equal(option(a, "3-year").printed_total_recomputes, true);
    assert.equal(option(a, "3-year").printed_total_difference, 0);
    assert.equal(option(a, "1-year").printed_total_recomputes, null);
  });

  test("golden A: serial totals at 2, 3 and 5 percent, rounded each year before summing", () => {
    assert.deepEqual(option(a, "3-year").versus_serial, [
      { escalation_percent: 2, serial_total: 262215.07, lock_saves: 2655.07 },
      { escalation_percent: 3, serial_total: 267424.67, lock_saves: 7864.67 },
      { escalation_percent: 5, serial_total: 278050.5, lock_saves: 18490.5 },
    ]);
    assert.equal(option(a, "5-year").versus_serial[0]?.serial_total, 445882.16);
  });

  test("golden A: break-even escalation, none for a one-year option", () => {
    assert.equal(option(a, "3-year").break_even_escalation_percent, 1.49);
    assert.equal(option(a, "5-year").break_even_escalation_percent, 0.66);
    assert.equal(option(a, "1-year").break_even_escalation_percent, null);
  });

  test("golden A: the 5-year rate anchors both shorter options", () => {
    assert.deepEqual(a.anchors, [
      {
        option: "1-year",
        anchor_option: "5-year",
        anchor_avg_per_year: 85680,
        ask_total: 85680,
        saving: 2520,
        option_source: "[Quote LQ-1101 p.1]",
        anchor_source: "[Quote LQ-1103 p.1]",
      },
      {
        option: "3-year",
        anchor_option: "5-year",
        anchor_avg_per_year: 85680,
        ask_total: 257040,
        saving: 2520,
        option_source: "[Quote LQ-1102 p.1]",
        anchor_source: "[Quote LQ-1103 p.1]",
      },
    ]);
    assert.match(a.summary, /3-year: \$86,520\/yr year one, \+\$2,520 \(\+3\.00%\)/);
  });

  // Golden case B: a cut from 240 to 180 seats, one stale quote, one printed total that is off.
  const b = compareOptions({
    asOf: "2027-03-01",
    baseline: { annual: 52800, quantity: 240 },
    options: [
      { label: "Q-2207", annual: 48600, quantity: 180, expires: "2027-02-15" },
      { label: "Q-2231", years: [46800, 48204], quantity: 180, printedTotal: 95040, expires: "2027-04-30" },
    ],
  });

  test("golden B: reduction penalty on both, with the unit rise", () => {
    const stale = option(b, "Q-2207");
    const live = option(b, "Q-2231");
    assert.deepEqual([stale.unit_price, stale.unit_change_percent, stale.reduction_penalty], [270, 22.73, true]);
    assert.deepEqual([live.unit_price, live.unit_change_percent, live.reduction_penalty], [260, 18.18, true]);
    assert.equal(live.quantity_change, -60);
    assert.deepEqual([stale.delta_vs_baseline, stale.delta_vs_baseline_percent], [-4200, -7.95]);
    assert.deepEqual([live.delta_vs_baseline, live.delta_vs_baseline_percent], [-6000, -11.36]);
  });

  test("golden B: a stale quote, and a printed total that does not recompute", () => {
    assert.equal(option(b, "Q-2207").stale, true);
    assert.equal(option(b, "Q-2231").stale, false);
    assert.equal(option(b, "Q-2231").term_total, 95004);
    assert.equal(option(b, "Q-2231").printed_total_recomputes, false);
    assert.equal(option(b, "Q-2231").printed_total_difference, 36);
    assert.equal(b.anchors.length, 0);
    assert.ok(option(b, "Q-2207").notes.some((n) => n.startsWith("Stale")));
  });

  test("a quote valid through the as-of date itself is not stale", () => {
    const r = compareOptions({ asOf: "2027-02-15", baseline: { annual: 100 }, options: [{ label: "x", annual: 100, expires: "2027-02-15" }] });
    assert.equal(r.options[0]?.stale, false);
  });

  test("printed totals: 50 cents off still recomputes, 51 cents does not", () => {
    const r = compareOptions({
      asOf: "2027-01-01",
      baseline: { annual: 1000 },
      options: [
        { label: "in", annual: 1000, termYears: 2, printedTotal: 2000.5 },
        { label: "out", annual: 1000, termYears: 2, printedTotal: 1999.49 },
      ],
    });
    assert.equal(option(r, "in").printed_total_recomputes, true);
    assert.equal(option(r, "out").printed_total_recomputes, false);
  });

  test("anchors skip stale options, other quantities and equal rates", () => {
    const r = compareOptions({
      asOf: "2027-01-01",
      baseline: { annual: 10000, quantity: 100 },
      options: [
        { label: "1y", annual: 10500, quantity: 100 },
        { label: "3y stale", annual: 9000, termYears: 3, quantity: 100, expires: "2026-12-31" },
        { label: "3y more seats", annual: 9500, termYears: 3, quantity: 120 },
        { label: "2y same rate", annual: 10500, termYears: 2, quantity: 100 },
      ],
    });
    assert.deepEqual(r.anchors, []);
  });

  test("a stale option gets no anchor either", () => {
    const r = compareOptions({
      asOf: "2027-01-01",
      baseline: { annual: 10000 },
      options: [
        { label: "1y stale", annual: 10500, expires: "2026-06-30" },
        { label: "3y", annual: 10000, termYears: 3 },
      ],
    });
    assert.deepEqual(r.anchors, []);
  });

  test("explicit years: delta from year one, average over the term", () => {
    const r = compareOptions({ asOf: "2027-01-01", baseline: { annual: 1000 }, options: [{ label: "ramp", years: [900, 1000, 1100] }] });
    const o = option(r, "ramp");
    assert.equal(o.delta_vs_baseline, -100);
    assert.equal(o.avg_per_year, 1000);
    assert.equal(o.term_total, 3000);
  });

  test("a printed unit price wins over year one divided by quantity", () => {
    const r = compareOptions({
      asOf: "2027-01-01",
      baseline: { annual: 1000, quantity: 10 },
      options: [{ label: "x", annual: 1000, quantity: 10, unitPrice: 95 }],
    });
    assert.equal(option(r, "x").unit_price, 95);
    assert.equal(option(r, "x").unit_change_percent, -5);
  });

  test("no quantities: unit checks are null, never a guess", () => {
    const o = option(a, "1-year");
    const r = compareOptions({ asOf: "2027-01-01", baseline: { annual: 1000 }, options: [{ label: "x", annual: 1100 }] });
    assert.ok(o.unit_price !== null);
    assert.deepEqual([option(r, "x").unit_price, option(r, "x").unit_change_percent, option(r, "x").reduction_penalty], [null, null, false]);
  });

  test("a zero baseline: percentages and break-even are null", () => {
    const r = compareOptions({ asOf: "2027-01-01", baseline: { annual: 0 }, options: [{ label: "x", annual: 500, termYears: 2 }] });
    assert.equal(option(r, "x").delta_vs_baseline_percent, null);
    assert.equal(option(r, "x").break_even_escalation_percent, null);
  });

  test("break-even outside the search band is null", () => {
    const r = compareOptions({ asOf: "2027-01-01", baseline: { annual: 100 }, options: [{ label: "huge", annual: 10000, termYears: 2 }] });
    assert.equal(option(r, "huge").break_even_escalation_percent, null);
  });

  test("a lock cheaper than flat has a negative break-even", () => {
    const r = compareOptions({ asOf: "2027-01-01", baseline: { annual: 1000 }, options: [{ label: "cut", annual: 900, termYears: 2 }] });
    const be = option(r, "cut").break_even_escalation_percent;
    assert.ok(be !== null && be < 0, `break-even ${be} is below zero`);
  });

  test("custom escalation rates and custom rules", () => {
    const r = compareOptions({ asOf: "2027-01-01", baseline: { annual: 1000 }, options: [{ label: "x", annual: 1000, termYears: 2 }], escalations: [10] });
    assert.deepEqual(option(r, "x").versus_serial, [{ escalation_percent: 10, serial_total: 2310, lock_saves: 310 }]);
    const rules: Rules = { ...DEFAULT_RULES, escalationRates: [4], printedTotalToleranceDollars: 5 };
    const r2 = compareOptions({ asOf: "2027-01-01", baseline: { annual: 1000 }, options: [{ label: "x", annual: 1000, termYears: 2, printedTotal: 2004 }] }, rules);
    assert.equal(r2.escalations[0], 4);
    assert.equal(option(r2, "x").printed_total_recomputes, true);
  });

  test("bad input is refused with a readable message", () => {
    const base = { asOf: "2027-01-01", baseline: { annual: 1000 } };
    assert.throws(() => compareOptions({ ...base, options: [] }), /at least one option/);
    assert.throws(() => compareOptions({ ...base, options: [{ label: "x", annual: 1 }, { label: "x", annual: 2 }] }), /used twice/);
    assert.throws(() => compareOptions({ ...base, options: [{ label: "x", years: [1], annual: 1 }] }), /not both/);
    assert.throws(() => compareOptions({ ...base, options: [{ label: "x" }] }), /give years/);
    assert.throws(() => compareOptions({ ...base, options: [{ label: "x", years: [] }] }), /cannot be empty/);
    assert.throws(() => compareOptions({ ...base, options: [{ label: "x", annual: -5 }] }), /cannot be negative/);
    assert.throws(() => compareOptions({ ...base, options: [{ label: "x", annual: 5, termYears: 1.5 }] }), /whole number/);
    assert.throws(() => compareOptions({ ...base, options: [{ label: "x", annual: 5, expires: "2027-02-30" }] }), /not a real calendar date/);
    assert.throws(() => compareOptions({ asOf: "2027-01-01", baseline: { annual: Number.NaN }, options: [{ label: "x", annual: 1 }] }), /must be a number/);
  });
});

describe("stay_test", () => {
  test("golden C: the 240 to 180 cut fails by $9,000", () => {
    const r = stayTest({ fullPrice: 52800, reducedPrice: 48600, cutQuantity: 60, fullQuantity: 240 });
    assert.equal(r.unit_price, 220);
    assert.equal(r.max_reduced_price, 39600);
    assert.equal(r.pass, false);
    assert.equal(r.overcharge, 9000);
    assert.equal(r.remaining_quantity, 180);
    assert.equal(r.implied_unit_after_cut, 270);
    assert.equal(r.implied_unit_change_percent, 22.73);
    assert.match(r.summary, /^Fail by \$9,000\./);
  });

  test("exactly at the ceiling passes; a cent over fails", () => {
    assert.equal(stayTest({ fullPrice: 52800, reducedPrice: 39600, cutQuantity: 60, fullQuantity: 240 }).pass, true);
    const over = stayTest({ fullPrice: 52800, reducedPrice: 39600.01, cutQuantity: 60, fullQuantity: 240 });
    assert.equal(over.pass, false);
    assert.equal(over.overcharge, 0.01);
  });

  test("a given unit rate, with no full quantity, leaves the per-unit figures null", () => {
    const r = stayTest({ fullPrice: 10000, reducedPrice: 7000, cutQuantity: 10, unitPrice: 250 });
    assert.equal(r.unit_price_basis, "given");
    assert.equal(r.max_reduced_price, 7500);
    assert.equal(r.pass, true);
    assert.equal(r.implied_unit_after_cut, null);
  });

  test("bad input", () => {
    assert.throws(() => stayTest({ fullPrice: 100, reducedPrice: 50, cutQuantity: 5 }), /unit_price or full_quantity/);
    assert.throws(() => stayTest({ fullPrice: 100, reducedPrice: 50, cutQuantity: 10, fullQuantity: 10 }), /less than the full quantity/);
    assert.throws(() => stayTest({ fullPrice: 100, reducedPrice: 50, cutQuantity: 0, fullQuantity: 10 }), /above 0/);
  });
});

describe("nte_sizing", () => {
  test("golden D: one scenario fits, the full rollout breaks the ceiling", () => {
    const r = nteSizing({
      nte: 420000,
      baseline: 310000,
      allowance: 15000,
      scenarios: [
        {
          name: "Planned growth",
          blocks: [
            { label: "Extra seats", quantity: 120, unitPrice: 30, periods: 12 },
            { label: "Premium add-on", quantity: 40, unitPrice: 45, periods: 12 },
          ],
        },
        {
          name: "Full rollout",
          blocks: [
            { label: "Extra seats", quantity: 300, unitPrice: 30, periods: 12 },
            { label: "Premium add-on", quantity: 40, unitPrice: 45, periods: 12 },
          ],
        },
      ],
    });
    assert.equal(r.fixed, 325000);
    assert.equal(r.fixed_headroom, 95000);
    assert.deepEqual(r.scenarios.map((s) => [s.name, s.blocks_total, s.total, s.headroom, s.over_ceiling]), [
      ["Planned growth", 64800, 389800, 30200, false],
      ["Full rollout", 129600, 454600, -34600, true],
    ]);
    assert.deepEqual(r.over_ceiling, ["Full rollout"]);
    assert.equal(r.largest_total, 454600);
    assert.match(r.summary, /change order: Full rollout/);
  });

  test("periods default to 1, the allowance to 0; no scenarios is fixed spend only", () => {
    const r = nteSizing({ nte: 1000, baseline: 600, scenarios: [{ name: "s", blocks: [{ label: "b", quantity: 2, unitPrice: 100 }] }] });
    assert.equal(r.scenarios[0]?.total, 800);
    const none = nteSizing({ nte: 1000, baseline: 600, scenarios: [] });
    assert.equal(none.largest_scenario, null);
    assert.equal(none.largest_total, 600);
  });

  test("a scenario landing exactly on the ceiling is not over it", () => {
    const r = nteSizing({ nte: 800, baseline: 600, scenarios: [{ name: "s", blocks: [{ label: "b", quantity: 2, unitPrice: 100 }] }] });
    assert.equal(r.scenarios[0]?.over_ceiling, false);
    assert.throws(() => nteSizing({ nte: 1, baseline: 1, scenarios: [{ name: "s", blocks: [] }, { name: "s", blocks: [] }] }), /used twice/);
  });
});

describe("proration_check", () => {
  test("golden E: no convention matches the invoice; the back-solve finds an earlier start", () => {
    const r = prorationCheck({ annual: 27600, startDate: "2027-02-10", endDate: "2027-12-31", checkAmount: 25180.27 });
    assert.equal(r.days, 325);
    assert.equal(r.year_length_days, 365);
    assert.deepEqual([r.whole_months, r.remainder_days, r.remainder_month_length], [10, 22, 31]);
    assert.deepEqual(
      r.conventions.map((c) => [c.convention, c.amount]),
      [
        ["daily_365", 24575.34],
        ["daily_actual_year", 24575.34],
        ["months_plus_days", 24632.26],
        ["whole_months_up", 25300],
        ["whole_months_down", 23000],
      ],
    );
    assert.deepEqual(r.matches, []);
    assert.deepEqual(r.back_solve, { implied_days: 333, implied_start_date: "2027-02-02", implied_months: 10.95 });
  });

  test("twelve months that hold 29 February make the actual year 366 days", () => {
    const r = prorationCheck({ annual: 36600, startDate: "2027-06-01", endDate: "2027-11-30", checkAmount: 18300 });
    assert.equal(r.days, 183);
    assert.equal(r.year_length_days, 366);
    const amount = (c: string) => r.conventions.find((x) => x.convention === c)?.amount;
    assert.equal(amount("daily_365"), 18350.14);
    assert.equal(amount("daily_actual_year"), 18300);
    assert.deepEqual(r.matches, ["daily_actual_year", "months_plus_days", "whole_months_up", "whole_months_down"]);
    assert.equal(r.back_solve, null);
  });

  test("a start on the 31st is held to shorter month ends", () => {
    const r = prorationCheck({ annual: 1200, startDate: "2027-01-31", endDate: "2027-03-30" });
    assert.deepEqual([r.whole_months, r.remainder_days], [2, 0]);
    assert.equal(r.check_amount, null);
    assert.deepEqual(r.matches, []);
    assert.equal(r.back_solve, null);
  });

  test("a single day, and five cents counts as a match", () => {
    const r = prorationCheck({ annual: 36500, startDate: "2027-03-01", endDate: "2027-03-01", checkAmount: 100.05 });
    assert.equal(r.days, 1);
    assert.ok(r.matches.includes("daily_365"));
    assert.throws(() => prorationCheck({ annual: 100, startDate: "2027-03-02", endDate: "2027-03-01" }), /before start/);
  });
});

describe("escalation_schedule", () => {
  test("golden F: a rate for each later year", () => {
    const r = escalationSchedule({ base: 64000, rates: [3, 4, 5] });
    assert.deepEqual(r.years.map((y) => y.amount), [64000, 65920, 68556.8, 71984.64]);
    assert.deepEqual(r.years.map((y) => y.step_percent), [null, 3, 4, 5]);
    assert.equal(r.term_total, 270461.44);
  });

  test("one rate over a number of years; one year; a decrease", () => {
    assert.equal(escalationSchedule({ base: 50000, rate: 3, years: 3 }).term_total, 154545);
    assert.equal(escalationSchedule({ base: 50000, rate: 3, years: 1 }).years.length, 1);
    assert.equal(escalationSchedule({ base: 1000, rates: [-10] }).years[1]?.amount, 900);
  });

  test("bad input", () => {
    assert.throws(() => escalationSchedule({ base: 1, rate: 2, years: 2, rates: [2] }), /not both/);
    assert.throws(() => escalationSchedule({ base: 1, rate: 2 }), /rate with years/);
    assert.throws(() => escalationSchedule({ base: 1, rates: [-100] }), /above -100/);
  });
});

describe("formatting", () => {
  test("money shows cents only when there are cents; deltas carry a sign", () => {
    assert.equal(formatMoney(84000), "$84,000");
    assert.equal(formatMoney(87393.6), "$87,393.60");
    assert.equal(formatMoney(-4500), "-$4,500");
    assert.equal(formatDelta(4200, 5), "+$4,200 (+5.00%)");
    assert.equal(formatDelta(-4500, -3.57), "-$4,500 (-3.57%)");
    assert.equal(formatDelta(0, 0), "$0 (0.00%)");
    assert.equal(formatDelta(10, null), "+$10");
  });
});
