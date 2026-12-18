/**
 * The Renewals page (M18): what is committed through the fund's exit, the decisions before it,
 * and one row per active contract, ordered by its next decision date.
 */
import type { FundInputs } from "../../demo/fund.ts";
import type { Commitment } from "../../engine/commitments.ts";
import { daysBetween, formatDate } from "../../engine/dates.ts";
import { computePlan, type Plan } from "../../engine/plan.ts";
import { count, dateLabel, money, plural } from "../text.ts";
import { itemHref, type CsvModel, type TableModel, type TileModel } from "./shared.ts";

export interface RenewalsModel {
  exit: string;
  tiles: TileModel[];
  table: TableModel;
  csv: CsvModel;
}

/** The date of the next decision: the first notice before exit, or the day it is locked through. */
export function nextDecision(m: Commitment): Date {
  return m.decisions[0]?.lastSafe ?? m.lockedThrough;
}

function canChange(m: Commitment): string {
  return m.canChangeAt ? `Yes, at ${dateLabel(m.canChangeAt)}` : "No: runs past exit";
}

export function renewalsFromPlan(plan: Plan): RenewalsModel {
  const cm = [...plan.commitments].sort((a, b) => daysBetween(nextDecision(b), nextDecision(a)) || b.r0 - a.r0);
  const sum = (f: (m: Commitment) => number) => Math.round(cm.reduce((s, m) => s + f(m), 0) * 100) / 100;
  const clauses = cm.filter((m) => m.contract.clause);
  const coc = clauses.filter((m) => m.contract.clause?.kind === "change of control").length;
  const without = clauses.filter((m) => !m.contract.clause?.consentOnFile);
  const in90 = cm.filter((m) => m.noticeIn90);
  const missed = cm.filter((m) => m.missedNotice);
  const past = cm.filter((m) => m.runsPastExit);
  const exitFees = cm.filter((m) => m.convenience);
  const trueUps = cm.filter((m) => m.trueUp > 0);
  const decisions = sum((m) => m.decisions.length);

  const tiles: TileModel[] = [
    {
      label: "Committed through exit",
      value: money(sum((m) => m.expenseToBook)),
      detail: `${money(sum((m) => m.cashToPay))} cash still to pay`,
      definition: "Expense still to book from today to the earlier of each contract's locked-through date and exit.",
    },
    {
      label: "Decisions before exit",
      value: count(decisions),
      detail: `across ${plural(cm.filter((m) => m.decisions.length > 0).length, "contract")}`,
      definition: "Each renewal term end up to exit, each with its notice date.",
    },
    {
      label: "Notices in the next 90 days",
      value: count(in90.length),
      detail: `${money(in90.reduce((s, m) => s + m.r0, 0))} a year up for decision`,
      definition: "Open notices on contracts with no signed change.",
      link: { text: "Plan register", href: "#/plan" },
    },
    {
      label: "Missed notices",
      value: count(missed.length),
      detail: missed.length ? `${money(missed.reduce((s, m) => s + m.r0, 0))} a year renews as is` : "None",
      definition: "Auto-renewing contracts whose last safe notice date has passed with no decision.",
      link: { text: "Plan register", href: "#/plan" },
    },
    {
      label: "Runs past exit",
      value: count(past.length),
      detail: past.length ? `${money(sum((m) => m.afterExit))} committed after exit` : "None",
      definition: "Locked-through dates after the fund's exit.",
    },
    {
      label: "Change-of-control and assignment clauses",
      value: count(clauses.length),
      detail: `${coc} change of control, ${clauses.length - coc} assignment; ${without.length} without consent`,
      definition: "The close was itself a change of control.",
    },
    {
      label: "Exit fees to leave early",
      value: money(exitFees.reduce((s, m) => s + (m.convenience?.exitFee ?? 0), 0)),
      detail: exitFees.map((m) => m.contract.title).join(", ") || "None",
      definition: "Contracts that can end for convenience, for a fee.",
    },
    {
      label: "True-up exposure",
      value: money(sum((m) => m.trueUp)),
      detail: trueUps.map((m) => `${m.contract.title} ${money(m.trueUp)}`).join("; ") || "None",
      definition: "Units deployed over the units paid for, at the contract price.",
    },
  ];

  const table: TableModel = {
    caption: "Active contracts by next decision",
    head: [
      "Contract",
      "Run-rate now",
      "Locked through",
      "Next decision (last safe notice)",
      "Expense still to book",
      "Cash still to pay",
      "After exit",
      "Largest increase at next renewal",
      "Can it change before exit?",
      "Plan",
    ],
    rows: cm.map((m) => {
      const item = plan.items.find((i) => i.counted && i.contract.id === m.contract.id);
      const next = m.decisions[0];
      return {
        cells: [
          m.contract.title,
          money(m.rNow),
          `${dateLabel(m.lockedThrough)}${m.lockedReason === "term end" ? "" : ` (${m.lockedReason})`}`,
          next ? `${dateLabel(next.lastSafe)}${next.status === "missed" ? ", missed" : ""}` : "None before exit",
          m.usage ? "Usage, billed as used" : money(m.expenseToBook),
          m.usage ? "" : money(m.cashToPay),
          m.afterExit ? money(m.afterExit) : "",
          m.usage ? "Usage" : m.largestIncrease === null ? "Uncapped" : money(m.largestIncrease),
          canChange(m),
          item ? [{ text: item.o.id, href: itemHref(item) }] : "Renews as is",
        ],
        class: m.missedNotice ? "late-row" : undefined,
      };
    }),
    numeric: [1, 4, 5, 6, 7],
  };

  const csv: CsvModel = {
    filename: `renewals-${formatDate(plan.dates.asOf)}.csv`,
    head: [
      "Contract",
      "Vendor",
      "Run-rate at close",
      "Run-rate now",
      "Locked through",
      "Locked because",
      "Next decision",
      "Decisions before exit",
      "Expense still to book",
      "Cash still to pay",
      "After exit",
      "Largest increase at next renewal",
      "Can it change before exit",
      "Exit fee",
      "True-up",
      "Clause",
      "Consent on file",
      "Plan item",
    ],
    rows: cm.map((m) => {
      const item = plan.items.find((i) => i.counted && i.contract.id === m.contract.id);
      return [
        m.contract.title,
        m.contract.vendor,
        m.r0,
        m.rNow,
        formatDate(m.lockedThrough),
        m.lockedReason,
        m.decisions[0] ? formatDate(m.decisions[0].lastSafe) : "",
        m.decisions.length,
        m.usage ? null : m.expenseToBook,
        m.usage ? null : m.cashToPay,
        m.afterExit,
        m.largestIncrease,
        canChange(m),
        m.convenience?.exitFee ?? null,
        m.trueUp || null,
        m.contract.clause?.kind ?? "",
        m.contract.clause ? (m.contract.clause.consentOnFile ? "yes" : "no") : "",
        item?.o.id ?? "",
      ];
    }),
  };

  return { exit: `Fund exit, as planned: ${dateLabel(plan.dates.exit)}, 48 months after close.`, tiles, table, csv };
}

export function renewalsModel(asOf: Date, fund?: FundInputs): RenewalsModel {
  return renewalsFromPlan(computePlan(asOf, fund));
}
