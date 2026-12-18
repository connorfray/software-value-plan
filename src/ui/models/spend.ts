/**
 * The Spend page: the AP tie with its check row, the change from LTM to run-rate at close, spend
 * by vendor with a drill-down to contracts and AP lines, unmapped spend, spend outside scope, and
 * CSV downloads of the AP export and the contract list.
 */
import { AP_COLUMNS, type ApLine } from "../../demo/ap.ts";
import { costCenterOf } from "../../demo/company.ts";
import { CONTRACTS, type Contract } from "../../demo/contracts.ts";
import type { FundInputs } from "../../demo/fund.ts";
import { bookedBetween } from "../../engine/booking.ts";
import { formatDate, resolve, slashDate } from "../../engine/dates.ts";
import { computePlan, type Plan } from "../../engine/plan.ts";
import { cents, count, dateLabel, money, monthText, percent, range, signedMoney, signedPercent, upperFirst } from "../text.ts";
import type { CsvModel, TableModel } from "./shared.ts";

export interface SpendModel {
  tie: TableModel;
  tieNote: string;
  step0: TableModel;
  step0Note: string;
  vendors: TableModel;
  selected: { vendor: string; contracts: TableModel; lines: TableModel; note: string } | null;
  unmapped: TableModel;
  outOfScope: TableModel;
  apCsv: CsvModel;
  contractsCsv: CsvModel;
}

export function vendorSlug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function billingText(c: Contract): string {
  const b = c.billing;
  switch (b.kind) {
    case "prepaid":
      return "Prepaid each term";
    case "monthly":
      return b.amount ? `Monthly, billed ${money(b.amount)}` : "Monthly";
    case "card":
      return `Card, ${b.merchant}`;
    case "single":
      return "One invoice for the whole term";
    case "annualByName":
      return `Yearly invoice as ${b.supplier}, no PO`;
    case "usage":
      return "Usage, billed monthly";
  }
}

export function apCsv(plan: Plan): CsvModel {
  return {
    filename: `ap-export-${formatDate(plan.dates.asOf)}.csv`,
    head: [...AP_COLUMNS],
    rows: plan.baseline.ledger.map(({ line }) => apRow(line)),
  };
}

function apRow(l: ApLine): (string | number | null)[] {
  return [
    slashDate(l.accountingDate),
    l.journalNumber,
    l.journalSource,
    l.journalMemo,
    l.lineMemo,
    l.ledgerAccount,
    l.costCenter,
    l.program,
    l.project,
    l.supplier,
    l.merchant,
    l.purchaseOrder,
    l.invoiceNumber,
    l.spendCategory,
    l.debit,
    l.credit,
    l.net,
    l.serviceStart ? slashDate(l.serviceStart) : "",
    l.serviceEnd ? slashDate(l.serviceEnd) : "",
  ];
}

export function contractsCsv(plan: Plan): CsvModel {
  const asOf = plan.dates.asOf;
  return {
    filename: `contracts-${formatDate(asOf)}.csv`,
    head: [
      "Contract",
      "Vendor",
      "Department",
      "Cost Center",
      "Reseller",
      "Purchase Order",
      "Owner",
      "Price Lines",
      "Fixed Fee",
      "Run-rate at Close",
      "Billing",
      "Term End",
      "Notice Days",
      "Auto-renews (months)",
      "Renewal Cap %",
      "Clause",
      "Consent on File",
      "Exit for Convenience",
      "True-up",
    ],
    rows: CONTRACTS.map((c) => {
      const b = plan.baseline.contracts.find((x) => x.contract.id === c.id);
      return [
        c.title,
        c.vendor,
        c.department,
        costCenterOf(c.department),
        c.reseller ?? "",
        c.po ?? "",
        c.owner,
        c.lines.map((l) => `${l.name}: ${l.q} ${l.unit} at ${l.p}`).join("; "),
        c.fee,
        b?.r0 ?? 0,
        billingText(c),
        formatDate(resolve(c.termEnd, asOf)),
        c.noticeDays,
        c.autoRenewMonths,
        c.capPercent,
        c.clause ? `${c.clause.kind}: ${c.clause.effect}` : "",
        c.clause ? (c.clause.consentOnFile ? "yes" : "no") : "",
        c.convenience ? `${c.convenience.noticeDays} days' notice, exit fee ${c.convenience.exitFee}` : "",
        c.trueUp ? `${c.trueUp.line}: ${c.trueUp.deployed} deployed` : "",
      ];
    }),
  };
}

export function spendFromPlan(plan: Plan, selectedSlug: string | null): SpendModel {
  const b = plan.baseline;
  const t = b.tie;
  const d = plan.dates;
  const tie: TableModel = {
    caption: "AP tie",
    head: ["Line", "Amount"],
    rows: [
      { cells: ["AP invoiced in the LTM window, in scope", money(t.invoicedInWindow)] },
      { cells: ["Less: parts of those lines that book outside the window (deferred out)", money(-t.deferredOut)] },
      { cells: ["Plus: parts of lines dated outside the window that book inside it (released in)", signedMoney(t.releasedIn)] },
      { cells: ["LTM expense", money(t.ltmExpense)], class: "total-row" },
      { cells: ["Vendor totals", money(t.vendorTotals)] },
      { cells: ["Unmapped", money(t.unmapped)] },
      { cells: ["Check: vendor totals + unmapped - LTM expense", cents(t.check)], class: "check-row" },
    ],
    numeric: [1],
  };

  const step0Rows = b.contracts.filter((x) => x.step0 !== 0).sort((x, y) => Math.abs(y.step0) - Math.abs(x.step0));
  const unexplained = step0Rows.filter((x) => x.reason === "not yet explained").map((x) => x.contract.title);
  const step0: TableModel = {
    caption: "Already in effect at close",
    head: ["Contract", "Invoiced in LTM", "Booked in LTM", "Run-rate at close", "Step 0", "Reason"],
    rows: step0Rows.map((x) => ({
      cells: [x.contract.title, money(x.invoicedInWindow), money(x.ltm), money(x.r0), signedMoney(x.step0), upperFirst(x.reason ?? "no change")],
    })),
    foot: [
      { cells: ["Already in effect, explained", "", "", "", signedMoney(b.alreadyInEffect), "Started, ended, changed or one-off"] },
      {
        cells: [
          "Not yet explained",
          "",
          "",
          "",
          signedMoney(b.notYetExplained),
          unexplained.length ? `Baseline check failed: ${unexplained.join(", ")}` : "None",
        ],
      },
    ],
    numeric: [1, 2, 3, 4],
  };

  const vendors: TableModel = {
    caption: "Spend by vendor",
    head: ["Publisher", "Category", "How bought", "LTM", "Share", "Run-rate at close", "Already in effect"],
    rows: b.vendors.map((v) => ({
      cells: [
        [{ text: v.vendor, href: `#/spend/${vendorSlug(v.vendor)}` }],
        v.category,
        upperFirst(v.howBought || "no contract"),
        money(v.ltm),
        percent(t.ltmExpense === 0 ? 0 : v.ltm / t.ltmExpense, 1),
        money(v.runRate),
        signedMoney(v.step0),
      ],
      class: selectedSlug === vendorSlug(v.vendor) ? "selected-row" : undefined,
      id: `vendor-${vendorSlug(v.vendor)}`,
    })),
    foot: [
      {
        cells: [
          "All vendors",
          "",
          "",
          money(t.vendorTotals),
          percent(t.ltmExpense === 0 ? 0 : t.vendorTotals / t.ltmExpense, 1),
          money(b.contractRunRate),
          signedMoney(Math.round(b.vendors.reduce((s, v) => s + v.step0, 0) * 100) / 100),
        ],
      },
    ],
    numeric: [3, 4, 5, 6],
  };

  let selected: SpendModel["selected"] = null;
  const v = selectedSlug ? b.vendors.find((x) => vendorSlug(x.vendor) === selectedSlug) : undefined;
  if (v) {
    const first = d.ltmFirstMonth;
    const last = d.ltmLastMonth;
    const entries = [...v.contracts.flatMap((x) => x.entries), ...(v.uncontracted?.entries ?? [])].sort(
      (x, y) => x.line.accountingDate.getTime() - y.line.accountingDate.getTime() || x.index - y.index,
    );
    selected = {
      vendor: v.vendor,
      note: `${v.vendor}: ${count(entries.length)} AP lines${entries.length ? `, ${range(monthText(entries[0]!.line.accountingDate), monthText(entries[entries.length - 1]!.line.accountingDate))}` : ""}. LTM ${money(v.ltm)}; run-rate at close ${money(v.runRate)}.`,
      contracts: {
        caption: `${v.vendor} contracts`,
        head: ["Contract", "PO", "Billing", "Term end", "LTM", "Run-rate at close", "Step 0", "Baseline check"],
        rows: v.contracts.map((x) => ({
          cells: [
            x.contract.title,
            x.contract.po ?? "No PO",
            billingText(x.contract),
            dateLabel(resolve(x.contract.termEnd, d.asOf)),
            money(x.ltm),
            money(x.r0),
            signedMoney(x.step0),
            x.checkSkipped
              ? "Skipped (usage)"
              : x.ended
                ? "Ended before close"
                : x.checkPasses
                  ? `Passes (AP ${money(x.apRate)})`
                  : `Fails (AP ${money(x.apRate)}, ${signedPercent(x.checkGapPercent ?? 0)})`,
          ],
        })),
        numeric: [4, 5, 6],
      },
      lines: {
        caption: `${v.vendor} AP lines`,
        head: ["Accounting date", "Journal", "Supplier or merchant", "Line memo", "Net", "Service period", "Booked in LTM", "Matched by"],
        rows: entries.map((e) => {
          const a = e.attribution;
          const rule =
            a.scope === "in"
              ? a.rule === "po"
                ? `${e.line.purchaseOrder}${a.via ? `, ${a.via}` : ""}`
                : a.rule === "name"
                  ? "Name on the line"
                  : "Unmapped"
              : "Outside scope";
          return {
            cells: [
              dateLabel(e.line.accountingDate),
              e.line.journalNumber,
              e.line.supplier || e.line.merchant,
              e.line.lineMemo,
              money(e.line.net),
              e.line.serviceStart && e.line.serviceEnd ? range(slashDate(e.line.serviceStart), slashDate(e.line.serviceEnd)) : "None",
              money(bookedBetween(e.parts, first, last)),
              rule,
            ],
          };
        }),
        numeric: [4, 6],
      },
    };
  }

  const unmappedItems = b.uncontracted.filter((u) => u.vendor === null);
  const unmapped: TableModel = {
    caption: "Unmapped spend",
    head: ["Name on the line", "How bought", "Lines", "LTM", "Run-rate at close"],
    rows: unmappedItems.map((u) => ({
      cells: [
        u.label,
        u.entries.every((e) => e.line.journalSource === "Card Statement") ? "Card" : "Invoice without a PO",
        count(u.entries.length),
        money(u.ltm),
        money(u.runRate),
      ],
    })),
    foot: [
      {
        cells: [
          "Total",
          "",
          count(unmappedItems.reduce((s, u) => s + u.entries.length, 0)),
          money(t.unmapped),
          money(Math.round(unmappedItems.reduce((s, u) => s + u.runRate, 0) * 100) / 100),
        ],
      },
    ],
    numeric: [2, 3, 4],
  };

  const outOfScope: TableModel = {
    caption: "Outside scope, by account",
    head: ["Ledger account", "Lines", "Booked in LTM"],
    rows: b.outOfScope.map((o) => ({ cells: [o.account, count(o.lines), money(o.ltm)] })),
    numeric: [1, 2],
  };

  return {
    tie,
    tieNote: `LTM runs ${range(dateLabel(d.ltmStart), dateLabel(d.ltmEnd))}, the 12 full months before the close month. Only ledger accounts 6100 and 6150 are in scope.`,
    step0,
    step0Note: `Run-rate at close ${money(b.runRateAtClose)} less LTM ${money(b.ltm)}, per contract, with the first reason that fits. Every other contract: ${cents(0)}.`,
    vendors,
    selected,
    unmapped,
    outOfScope,
    apCsv: apCsv(plan),
    contractsCsv: contractsCsv(plan),
  };
}

export function spendModel(asOf: Date, fund: FundInputs | undefined, selectedSlug: string | null = null): SpendModel {
  return spendFromPlan(computePlan(asOf, fund), selectedSlug);
}
