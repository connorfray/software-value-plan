/**
 * Shapes and sentences that several pages share. Models return strings and rows only; the views
 * turn them into elements with createElement and textContent.
 */
import { COMPANY } from "../../demo/company.ts";
import { FUND } from "../../demo/fund.ts";
import type { Flag, Issue, Plan, PlanItem } from "../../engine/plan.ts";
import type { PlanDates } from "../../engine/dates.ts";
import { fiscalYearLabel, monthName } from "../../engine/dates.ts";
import { dateLabel, daysFrom, listJoin, money, planDayLabel, plural, range, signedPercent } from "../text.ts";

export type Inline = string | { text: string; href: string } | { strong: string } | { small: string };
export type CellModel = string | Inline[];

export interface RowModel {
  cells: CellModel[];
  class?: string;
  id?: string;
}

export interface TableModel {
  caption: string;
  head: string[];
  rows: RowModel[];
  foot?: RowModel[];
  /** Column indexes to align right, for figures. */
  numeric?: number[];
}

export interface TileModel {
  label: string;
  value: string;
  detail: string;
  definition: string;
  link?: { text: string; href: string };
}

export interface Pair {
  label: string;
  value: string;
  note?: string;
}

export interface FlagModel {
  title: string;
  text: string;
  href: string;
}

export interface CsvModel {
  filename: string;
  head: string[];
  rows: (string | number | null)[][];
}

export const ROUTES = [
  { path: "", label: "Brief" },
  { path: "plan", label: "Plan" },
  { path: "negotiations", label: "Negotiations" },
  { path: "spend", label: "Spend" },
  { path: "renewals", label: "Renewals" },
  { path: "method", label: "Method" },
] as const;

export const NOTICE_STRIP =
  "Invented demo. Larkfield Group, Corrowind Capital Partners and every figure are fictional. Nothing you type leaves this browser.";

export const AUTHORSHIP_LINE = "Specified and directed by Connor Fray. Code written by Claude Code.";

export function companyLine(): string {
  return `${COMPANY.name}, owned by ${FUND.name}, ${FUND.vehicle}`;
}

/** The as-of line every route shows: date, plan day, LTM window and fiscal year. */
export function asOfParts(dates: PlanDates): string[] {
  return [
    `As of ${dateLabel(dates.asOf)}`,
    planDayLabel(dates.planDay),
    `LTM ${range(dateLabel(dates.ltmStart), dateLabel(dates.ltmEnd))}`,
    fiscalYearLabel(dates.fiscalYear),
  ];
}

export function itemHref(item: PlanItem): string {
  return `#/plan/${item.o.id}`;
}

export function flagModel(f: Flag): FlagModel {
  const href = f.item ? itemHref(f.item) : "#/renewals";
  if (f.kind === "late" && f.item) {
    const left = f.item.notice?.daysLeft ?? 0;
    return { title: f.contract.title, text: `${plural(f.item.daysLate, "day")} past start-by, notice ${daysFrom(left)}.`, href };
  }
  if (f.kind === "missed") {
    if (f.item) {
      return { title: f.contract.title, text: `Notice missed, ${money(f.item.s.base)} a year slips to ${dateLabel(f.item.effective)}.`, href };
    }
    return {
      title: f.contract.title,
      text: `Notice missed on ${dateLabel(f.commitment.timing.current.lastSafe)}: it renews as is to ${dateLabel(f.commitment.lockedThrough)}.`,
      href,
    };
  }
  const clause = f.contract.clause;
  return {
    title: f.contract.title,
    text: clause?.flag ?? `${clause?.effect ?? "A change-of-control clause"}, and no consent is on file.`,
    href: f.item ? href : "#/renewals",
  };
}

/** The months a leak shows in: "November", or "November and December". */
function leakMonths(item: PlanItem): string {
  const months = item.realization?.months.filter((m) => !m.passed) ?? [];
  return listJoin(months.map((m) => monthName(m.month)));
}

/** True when the leaking months were billed at the old run-rate. */
function billedOldPrice(item: PlanItem): boolean {
  const old = Math.round((item.baseline.r0 / 12) * 100) / 100;
  return (item.realization?.months ?? []).filter((m) => !m.passed).every((m) => Math.abs(m.booked - old) < 0.01);
}

export function issueModel(issue: Issue): FlagModel {
  switch (issue.kind) {
    case "baseline check": {
      const b = issue.baseline;
      const gap = b.checkGapPercent ?? 0;
      const tail = b.checkExplained
        ? " A note on file explains the gap."
        : issue.item
          ? ` ${issue.item.o.id} shows no higher than identified until the gap is explained.`
          : " Explain the gap before planning a saving here.";
      return {
        title: issue.contract.title,
        text: `Baseline check failed: AP runs at ${money(b.apRate)} a year against ${money(b.r0)} on the contract (${signedPercent(gap)}).${tail}`,
        href: issue.item ? itemHref(issue.item) : "#/spend",
      };
    }
    case "leak": {
      const months = issue.realization.months.filter((m) => !m.passed);
      const booked = months.reduce((sum, m) => sum + m.booked, 0);
      const expected = months.reduce((sum, m) => sum + m.expected, 0);
      const what = billedOldPrice(issue.item) ? "Billed the old price" : "Billed above the new price";
      return {
        title: issue.contract.title,
        text: `${what} in ${leakMonths(issue.item)}: ${money(Math.round(booked * 100) / 100)} against ${money(Math.round(expected * 100) / 100)} expected, ${money(issue.realization.leak)} over. Ask for a credit.`,
        href: itemHref(issue.item),
      };
    }
    case "known increase": {
      const k = issue.increase;
      const unit = k.contract.lines.find((l) => l.name === k.line)?.unit ?? "units";
      return {
        title: issue.contract.title,
        text: `Known increase not in the plan: ${plural(k.units, unit.replace(/s$/, ""), unit)} over at true-up, ${money(k.amount)} a year.`,
        href: "#/renewals",
      };
    }
    case "case order":
      return {
        title: `${issue.item.o.id}, ${issue.contract.title}`,
        text: issue.item.o.signed
          ? "A signed item needs three equal cases. It is left out of every total."
          : `The cases must run low, base, high in rising order, and they read ${money(issue.item.s.low)}, ${money(issue.item.s.base)} and ${money(issue.item.s.high)}. It is left out of every total.`,
        href: itemHref(issue.item),
      };
    case "signed before close":
      return {
        title: `${issue.item.o.id}, ${issue.contract.title}`,
        text: "Signed before close, so the change belongs in run-rate at close, not in the plan. It is left out of every total.",
        href: itemHref(issue.item),
      };
    case "pays back after exit":
      return {
        title: `${issue.item.o.id}, ${issue.contract.title}`,
        text: "Its one-time costs pay back only after the fund's exit.",
        href: itemHref(issue.item),
      };
    case "flag":
      return { ...flagModel(issue.flag) };
  }
}

/** The tracking line: what invoices show for each signed change. */
export function trackingLine(plan: Plan): string {
  const signed = plan.items.filter((i) => i.counted && i.signed && i.realization);
  const parts: string[] = [];
  for (const i of signed.filter((x) => x.realization?.status === "seen")) {
    parts.push(`${i.contract.title} confirmed on invoices.`);
  }
  for (const i of signed.filter((x) => x.realization?.status === "leaking")) {
    const what = billedOldPrice(i) ? "billed the old price" : "billed above the new price";
    parts.push(`${i.contract.title} ${what} in ${leakMonths(i)}: ${money(i.realization?.leak ?? 0)} over, ask for a credit.`);
  }
  const notYet = signed.filter((x) => x.realization?.status === "not yet visible").length;
  if (notYet > 0) parts.push(`${notYet} signed ${notYet === 1 ? "change" : "changes"} not yet visible.`);
  return parts.length > 0 ? parts.join(" ") : "No signed changes to track yet.";
}

/** "Thu, Apr 1, 2027 (105 days left)". */
export function noticeText(item: PlanItem): string {
  if (!item.notice) return "Decided";
  const n = item.notice;
  const left = n.status === "missed" ? "missed" : n.status === "due_today" ? "due today" : `${plural(n.daysLeft, "day")} left`;
  return `${dateLabel(n.lastSafe)} (${left})`;
}

/** "Tue, Nov 10, 2026, 37 days late" or the date alone. */
export function startByText(item: PlanItem): string {
  if (!item.startBy) return "Signed";
  return item.late ? `${dateLabel(item.startBy)}, ${plural(item.daysLate, "day")} late` : dateLabel(item.startBy);
}
