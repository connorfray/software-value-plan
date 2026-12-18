/**
 * The one-page brief for the CFO and the fund's operating partner. It gets forwarded, so it never
 * holds an opening ask or a walk-away.
 */
import { COMPANY } from "../../demo/company.ts";
import { FUND, type FundInputs } from "../../demo/fund.ts";
import { fiscalYearLabel } from "../../engine/dates.ts";
import { computePlan, type Plan } from "../../engine/plan.ts";
import { stageLabel } from "../../engine/stages.ts";
import {
  cents,
  dateLabel,
  money,
  multipleLabel,
  percent,
  planDayLabel,
  plural,
  range,
  shortMoney,
  shortName,
  signedShort,
} from "../text.ts";
import {
  AUTHORSHIP_LINE,
  flagModel,
  itemHref,
  noticeText,
  startByText,
  trackingLine,
  type FlagModel,
  type Pair,
  type TableModel,
  type TileModel,
} from "./shared.ts";

export interface BridgeBar {
  label: string;
  kind: "total" | "step";
  /** For a step, the change: positive adds to spend, negative lowers it. For a total, the level. */
  amount: number;
  /** The level before and after the bar. */
  from: number;
  to: number;
  short: string;
  exact: string;
  note?: string;
}

export interface BriefModel {
  header: { company: string; fund: string; day: string; close: string; ltm: string; fiscalYear: string };
  summary: string;
  tiles: TileModel[];
  multiple: number;
  bridge: { title: string; bars: BridgeBar[]; table: TableModel; knownIncreases: string };
  stages: { note: string; table: TableModel; tracking: string };
  actNext: TableModel;
  thisYear: { title: string; rows: Pair[]; note: string };
  liveBy: string;
  negotiations: TableModel;
  beforeExit: Pair[];
  belowTheLine: Pair[];
  flags: FlagModel[];
  method: string[];
  closing: string;
}

export function bridgeSeven(plan: Plan): BridgeBar[] {
  const b = plan.baseline;
  const t = plan.totals.all.base;
  const bars: BridgeBar[] = [];
  let level = 0;
  const total = (label: string, value: number) => {
    bars.push({ label, kind: "total", amount: value, from: 0, to: value, short: shortMoney(value), exact: money(value) });
    level = value;
  };
  const step = (label: string, amount: number, note?: string) => {
    const from = level;
    level = Math.round((level + amount) * 100) / 100;
    bars.push({ label, kind: "step", amount, from, to: level, short: signedShort(amount), exact: amount > 0 ? `+${money(amount)}` : money(amount), note });
  };
  total("LTM expense", b.ltm);
  step("Already in effect", Math.round((b.alreadyInEffect + b.notYetExplained) * 100) / 100, `including ${money(b.notYetExplained)} not yet explained`);
  total("Run-rate at close", b.runRateAtClose);
  step("Eliminate", -Math.round((t.bars.eliminate + t.bars.addedCapacity) * 100) / 100, "net of added capacity");
  step("Right-size", -Math.round((t.bars.fewerUnits + t.bars.addedUnits) * 100) / 100, "net");
  step("Reprice", -Math.round((t.bars.lowerRates + t.bars.increases) * 100) / 100, "net");
  total("Run-rate after the plan", t.runRateAfter);
  return bars;
}

export function bridgeTable(caption: string, bars: BridgeBar[]): TableModel {
  return {
    caption,
    head: ["Step", "Amount", "Running level"],
    rows: bars.map((bar) => ({
      cells: [bar.note ? `${bar.label} (${bar.note})` : bar.label, bar.exact, money(bar.to)],
      class: bar.kind === "total" ? "total-row" : undefined,
    })),
    numeric: [1, 2],
  };
}

/** The sentence at the top of the brief, built from the numbers. */
export function summarySentence(plan: Plan): string {
  const b = plan.baseline;
  const all = plan.totals.all;
  const driver = [...b.contracts].sort((x, y) => Math.abs(y.step0) - Math.abs(x.step0))[0];
  const driverText = driver && driver.step0 !== 0 ? `, driven by ${driver.contract.step0Story ?? driver.contract.title} (${signedShort(driver.step0)})` : "";
  const noted = plan.items.find((i) => i.counted && i.o.briefNote);
  const including = noted?.o.briefNote ? `, including ${noted.o.briefNote}` : "";
  const signed = plan.totals.signed.base.s;
  return (
    `${COMPANY.short} spent ${shortMoney(b.ltm)} on software in the year before close; the run-rate at close is ${shortMoney(b.runRateAtClose)}${driverText}. ` +
    `The plan takes out ${shortMoney(all.base.s)} a year (${range(shortMoney(all.low.s), shortMoney(all.high.s))})${including}. ` +
    `${shortMoney(signed)} is signed, worth ${shortMoney(plan.value.ev)} at your fund's ${multipleLabel(plan.fund.multiple)}.`
  );
}

export function briefFromPlan(plan: Plan): BriefModel {
  const d = plan.dates;
  const b = plan.baseline;
  const fy = fiscalYearLabel(d.fiscalYear);
  const all = plan.totals.all;
  const driver = [...b.contracts].sort((x, y) => Math.abs(y.step0) - Math.abs(x.step0))[0];
  const low = plan.value.sensitivity[0];
  const high = plan.value.sensitivity[plan.value.sensitivity.length - 1];
  const signedThisYear = plan.thisYear.signed;

  const tiles: TileModel[] = [
    {
      label: "LTM expense",
      value: shortMoney(b.ltm),
      detail: `Tied to AP, check ${cents(b.tie.check)}`,
      definition: "Software booked by service period in the 12 months before close.",
      link: { text: "See the AP tie", href: "#/spend" },
    },
    {
      label: "Run-rate at close",
      value: shortMoney(b.runRateAtClose),
      detail: driver && driver.step0 !== 0 ? `${driver.contract.step0Label ?? driver.contract.title} ${signedShort(driver.step0)}` : "No change from LTM",
      definition: "What the contracts in force at close cost for a year, plus spend without a contract.",
      link: { text: "See the change from LTM", href: "#/spend" },
    },
    {
      label: "Recurring savings",
      value: `${shortMoney(all.base.s)} a year`,
      detail: `${range(shortMoney(all.low.s), shortMoney(all.high.s))}; ${percent(plan.shareOfRunRate, 1)} of run-rate; ${percent(plan.shareOfEbitda, 2)} of LTM EBITDA`,
      definition: "Base case, every stage, split into eliminate, right-size and reprice.",
      link: { text: "See the plan", href: "#/plan" },
    },
    {
      label: "Value of signed savings",
      value: shortMoney(plan.value.ev),
      detail: `${range(shortMoney(low?.ev ?? 0), shortMoney(high?.ev ?? 0))} at ${range(multipleLabel(low?.multiple ?? 0), multipleLabel(high?.multiple ?? 0))}; ${fy} in-year ${shortMoney(signedThisYear)}`,
      definition: `${shortMoney(plan.value.evBase)} a year signed, at your fund's ${multipleLabel(plan.fund.multiple)}.`,
      link: { text: "See signed only", href: "#/plan/signed" },
    },
  ];

  const bars = bridgeSeven(plan);
  const known = plan.knownIncreases;
  const knownText =
    known.length === 0
      ? "Known increases not in the plan: none."
      : `Known increases not in the plan: ${money(known.reduce((sum, k) => sum + k.amount, 0))} a year (${known.map((k) => `${shortName(k.contract.title)} true-up`).join(", ")}).`;

  const stageRows = plan.stages.map((s) => ({
    cells: [stageLabel(s.stage), String(s.count), money(s.s), money(s.thisYear)],
    class: s.stage === "contracted" || s.stage === "realized" ? "signed-row" : undefined,
  }));

  const actNext: TableModel = {
    caption: "Act next",
    head: ["Saving", "Owner", "Start by", "Last safe notice", "Base a year"],
    rows: plan.actNext.map((i) => ({
      cells: [[{ text: i.contract.title, href: itemHref(i) }], i.o.owner, startByText(i), noticeText(i), money(i.s.base)],
      class: i.late ? "late-row" : undefined,
    })),
    numeric: [4],
  };

  const ty = plan.thisYear;
  const named = ty.costItems.filter((c) => c.kind !== "double-running").map((c) => `${c.label} ${money(c.thisYear)}`);
  const runningThisYear = Math.round(ty.costItems.filter((c) => c.kind === "double-running").reduce((s, c) => s + c.thisYear, 0) * 100) / 100;
  if (runningThisYear !== 0) named.push(`double-running ${money(runningThisYear)}`);
  const spillNext = Math.round(ty.costItems.reduce((s, c) => s + c.nextYear, 0) * 100) / 100;
  const spillLater = Math.round(ty.costItems.reduce((s, c) => s + c.later, 0) * 100) / 100;
  const spill = Math.round((spillNext + spillLater) * 100) / 100;
  const costNote =
    named.length === 0
      ? undefined
      : `${named.join(", ")}${spill > 0 ? `; the other ${money(spill)} falls in ${fiscalYearLabel(d.nextFiscalYear)}${spillLater > 0 ? " or later" : ""}` : ""}`;
  const thisYear = {
    title: `This fiscal year (${fy})`,
    rows: [
      { label: "Signed, in-year", value: money(ty.signed) },
      { label: "Pipeline, in-year", value: money(ty.pipeline) },
      { label: `One-time costs dated in ${fy}`, value: money(-ty.costs), note: costNote },
      { label: "Net", value: money(ty.net) },
    ],
    note: "In-year savings less one-time costs. Credits are left out.",
  };

  const negotiations: TableModel = {
    caption: "Top three negotiations",
    head: ["Vendor", "Run-rate at close", "Renewal", "Start by", "Target saving"],
    rows: plan.negotiations.map((n) => ({
      cells: [
        n.input ? [{ text: n.vendor, href: `#/negotiations/${n.input.slug}` }] : n.vendor,
        money(n.vendorRunRate),
        dateLabel(n.item.effective),
        n.item.startBy ? dateLabel(n.item.startBy) : "",
        money(n.item.s.base),
      ],
    })),
    numeric: [1, 4],
  };

  const cm = plan.commitments;
  const sum = (f: (m: (typeof cm)[number]) => number) => Math.round(cm.reduce((s, m) => s + f(m), 0) * 100) / 100;
  const clauses = cm.filter((m) => m.contract.clause);
  const coc = clauses.filter((m) => m.contract.clause?.kind === "change of control").length;
  const assign = clauses.length - coc;
  const noConsent = clauses.filter((m) => !m.contract.clause?.consentOnFile).length;
  const missed = cm.filter((m) => m.missedNotice);
  const pastExit = cm.filter((m) => m.runsPastExit);
  const withDecisions = cm.filter((m) => m.decisions.length > 0).length;
  const beforeExit: Pair[] = [
    { label: "Committed through exit", value: `${money(sum((m) => m.expenseToBook))} expense still to book; ${money(sum((m) => m.cashToPay))} cash still to pay` },
    { label: "Renewal decisions before exit", value: `${plural(sum((m) => m.decisions.length), "decision")} across ${plural(withDecisions, "contract")}` },
    { label: "Missed notices", value: missed.length === 0 ? "None" : `${missed.length} (${money(missed.reduce((s, m) => s + m.r0, 0))} a year)` },
    {
      label: "Contracts that run past exit",
      value: pastExit.length === 0 ? "None" : `${pastExit.length} (${money(sum((m) => m.afterExit))} committed after exit)`,
    },
    {
      label: "Change-of-control and assignment clauses",
      value: `${clauses.length} (${coc} change of control, ${assign} assignment), ${noConsent} without consent`,
    },
    { label: "Exit fees to leave early", value: money(sum((m) => m.convenience?.exitFee ?? 0)) },
    { label: "True-up exposure", value: money(sum((m) => m.trueUp)) },
  ];

  const btl = plan.belowTheLine;
  const costParts = btl.pipelineCostItems.map((i) => {
    const named = i.costs.filter((c) => c.kind !== "double-running");
    const running = Math.round(i.costs.filter((c) => c.kind === "double-running").reduce((s, c) => s + c.amount, 0) * 100) / 100;
    const pay = i.payback !== null ? `, payback ${i.payback.toFixed(1)} months` : i.noPayback ? ", no payback" : "";
    const head = named.length > 0 ? named.map((c) => `${c.label} ${money(c.amount)}`).join(", ") : `${shortName(i.contract.title)} double-running ${money(running)}`;
    return `${head}${named.length > 0 && running > 0 ? ` plus ${money(running)} double-running` : ""}${pay}`;
  });
  const belowTheLine: Pair[] = [
    { label: "Negotiation performance, signed deals", value: money(btl.np) },
    { label: "Cost avoidance, signed deals", value: money(btl.ca) },
    { label: "Credits, signed deals", value: money(btl.credits) },
    { label: "One-time costs in the pipeline", value: money(btl.pipelineCosts), note: costParts.join("; ") },
  ];
  if (plan.prepay) {
    const p = plan.prepay.result;
    belowTheLine.push({
      label: "Prepayment cash",
      value: `${money(p.extraCash)} extra at signing`,
      note: `${shortName(plan.prepay.item.contract.title)}, ${p.years} years upfront at ${Math.round(p.discount * 100)}% off: implied return ${p.impliedReturn === null ? "none" : `${p.impliedReturn.toFixed(2)}%`} against a ${p.costOfDebt}% cost of debt, so ${p.recommendation}.`,
    });
  }

  return {
    header: {
      company: COMPANY.name,
      fund: `${FUND.name}, ${FUND.vehicle}`,
      day: planDayLabel(d.planDay),
      close: `Close ${dateLabel(d.close)}`,
      ltm: `LTM ${range(dateLabel(d.ltmStart), dateLabel(d.ltmEnd))}`,
      fiscalYear: fy,
    },
    summary: summarySentence(plan),
    tiles,
    multiple: plan.fund.multiple,
    bridge: { title: "From last year's spend to the run-rate after the plan", bars, table: bridgeTable("The bridge as a table", bars), knownIncreases: knownText },
    stages: {
      note: "Only contracted and realized savings carry a multiple",
      table: {
        caption: "Savings by stage",
        head: ["Stage", "Items", "Run-rate", fy],
        rows: stageRows,
        foot: [
          {
            cells: [
              "Total",
              String(plan.stages.reduce((s, x) => s + x.count, 0)),
              money(all.base.s),
              money(Math.round(plan.stages.reduce((s, x) => s + x.thisYear, 0) * 100) / 100),
            ],
          },
        ],
        numeric: [1, 2, 3],
      },
      tracking: trackingLine(plan),
    },
    actNext,
    thisYear,
    liveBy: plan.allLiveBy ? `Every saving in the plan is live by ${dateLabel(plan.allLiveBy)}.` : "No savings in the plan yet.",
    negotiations,
    beforeExit,
    belowTheLine,
    flags: plan.flags.slice(0, 3).map(flagModel),
    method: [
      "LTM is the twelve months before close, booked by service period and tied to AP to the cent.",
      "Each saving is split in a fixed order (eliminate, right-size at today's price, then reprice), timed from its notice date, and counts as realized only when invoices show the new price.",
      "Only contracted and realized savings carry the fund's multiple; credits, negotiation performance and cost avoidance stay below the line.",
    ],
    closing: `Invented demo data. As of ${dateLabel(d.asOf)}. ${AUTHORSHIP_LINE}`,
  };
}

export function briefModel(asOf: Date, fund?: FundInputs): BriefModel {
  return briefFromPlan(computePlan(asOf, fund));
}
