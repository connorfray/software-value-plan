/**
 * The AP export generator. It runs at load and covers the 24 closed months before the as-of
 * month, plus any earlier prepaid invoice whose service period reaches the LTM window. Nothing is
 * generated in the open month. Every date is tied to a month start, so the export depends only on
 * the as-of month and is cached by it.
 */
import { roundMoney as r } from "../lib/contract-math/math.ts";
import {
  addDays,
  addMonths,
  daysBetween,
  fromMonthIndex,
  monthEnd,
  monthIndex,
  monthName,
  planDates,
  resolve,
  termStartFor,
  type RelDate,
} from "../engine/dates.ts";
import { contractRunRate, targetRunRate } from "../engine/levers.ts";
import { CONTRACTS, UNCONTRACTED, type Contract } from "./contracts.ts";
import { OPPORTUNITIES } from "./opportunities.ts";
import { costCenterOf, ledgerAccount, reseller, SPEND_CATEGORIES, vendor, type JournalSource } from "./company.ts";

export interface ApLine {
  accountingDate: Date;
  journalNumber: string;
  journalSource: JournalSource;
  journalMemo: string;
  lineMemo: string;
  ledgerAccount: string;
  costCenter: string;
  program: string;
  project: string;
  supplier: string;
  merchant: string;
  purchaseOrder: string;
  invoiceNumber: string;
  spendCategory: string;
  debit: number;
  credit: number;
  net: number;
  serviceStart: Date | null;
  serviceEnd: Date | null;
}

export const AP_COLUMNS = [
  "Accounting Date",
  "Journal Number",
  "Journal Source",
  "Journal Memo",
  "Line Memo",
  "Ledger Account",
  "Cost Center",
  "Program",
  "Project",
  "Supplier",
  "Merchant",
  "Purchase Orders",
  "Invoice Number",
  "Spend Category",
  "Debit",
  "Credit",
  "Net Amount",
  "Service Start",
  "Service End",
] as const;

/** mulberry32: a small seeded generator, so the invented card amounts are the same on every load. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A value between low and high, in cents, keyed by the relative month and a salt. */
function seededAmount(relMonth: number, salt: number, low: number, high: number): number {
  const next = mulberry32(20240 + (relMonth + 100) * 7919 + salt * 104729);
  next();
  return r(low + (high - low) * next());
}

const SHORT_DATE = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const short = (d: Date) => SHORT_DATE.format(d);

function yymm(date: Date): string {
  return `${String(date.getUTCFullYear() % 100).padStart(2, "0")}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** A short code for a supplier, used in invoice numbers. */
function supplierCode(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z ]/g, " ").split(/\s+/).filter(Boolean);
  return ((words[0] ?? "X").slice(0, 3) + (words[1]?.[0] ?? "")).padEnd(3, "X");
}

/** Term start of a contract: given, or the day after the term end moved back by the term's length. */
export function termStartOf(c: Contract, asOf: Date): Date {
  if (c.termStart) return resolve(c.termStart, asOf);
  return termStartFor(resolve(c.termEnd, asOf), c.termMonths);
}

/** The signed change on a contract, if any, with its target run-rate. */
export function signedChangeOf(c: Contract): { effective: RelDate; r1: number; renewal: boolean; termMonths: number } | null {
  const o = OPPORTUNITIES.find((x) => x.contractId === c.id && x.signed);
  if (!o || !o.signed) return null;
  return { effective: o.signed.effective, r1: targetRunRate(c, o.cases.base), renewal: o.signed.renewal, termMonths: o.signed.termMonths };
}

function supplierFor(c: Contract, date: Date, asOf: Date): string {
  if (c.reseller) return reseller(c.reseller).supplierName;
  let name = vendor(c.vendor).supplierName;
  for (const s of c.supplierNames) {
    if (s.from === null || daysBetween(resolve(s.from, asOf), date) >= 0) name = s.name;
  }
  return name;
}

const cache = new Map<number, ApLine[]>();

/** The AP export for an as-of date. Cached by the as-of month, since nothing in it depends on the day. */
export function generateAp(asOf: Date): ApLine[] {
  const key = monthIndex(asOf);
  const hit = cache.get(key);
  if (hit) return hit;
  const lines = buildAp(asOf);
  cache.set(key, lines);
  return lines;
}

function buildAp(asOf: Date): ApLine[] {
  const dates = planDates(asOf);
  const openMonth = monthIndex(asOf);
  const firstMonth = openMonth - 24;
  const lastClosed = openMonth - 1;
  const out: ApLine[] = [];
  const journalSeq = new Map<string, number>();

  function journal(prefix: string, date: Date): string {
    const k = `${prefix}${yymm(date)}`;
    const n = (journalSeq.get(k) ?? 0) + 1;
    journalSeq.set(k, n);
    return `${prefix}-${yymm(date)}-${String(n).padStart(3, "0")}`;
  }

  function push(line: Omit<ApLine, "debit" | "credit" | "program" | "project"> & { program?: string; project?: string }): void {
    const net = r(line.net);
    out.push({
      ...line,
      program: line.program ?? "",
      project: line.project ?? "",
      debit: net > 0 ? net : 0,
      credit: net < 0 ? r(-net) : 0,
      net,
    });
  }

  const software = ledgerAccount("6100");

  for (const c of CONTRACTS) {
    const cc = costCenterOf(c.department);
    const po = c.po ?? "";
    const r0 = c.usage ? 0 : contractRunRate(c);
    const signed = signedChangeOf(c);
    const b = c.billing;

    if (b.kind === "prepaid" || b.kind === "annualByName") {
      const start0 = termStartOf(c, asOf);
      for (let k = 0; k < 10; k++) {
        const start = addMonths(start0, -k * c.termMonths);
        const end = addDays(addMonths(start0, -(k - 1) * c.termMonths), -1);
        const startMonth = monthIndex(start);
        if (monthIndex(end) < dates.ltmFirstMonth && startMonth < firstMonth) break;
        if (startMonth > lastClosed) continue;
        let annual = r0;
        for (const prior of c.priorPrices) {
          if (daysBetween(end, resolve(prior.until, asOf)) >= 0) annual = prior.annual;
        }
        const amount = r((annual * c.termMonths) / 12);
        const byName = b.kind === "annualByName";
        const supplier = byName ? b.supplier : supplierFor(c, start, asOf);
        push({
          accountingDate: start,
          journalNumber: journal("SI", start),
          journalSource: "Supplier Invoice",
          journalMemo: byName ? `${c.product} annual renewal` : `${c.title}, ${c.termMonths === 12 ? "annual" : `${c.termMonths}-month`} subscription`,
          lineMemo: `${c.title}, ${short(start)} to ${short(end)}`,
          ledgerAccount: software,
          costCenter: cc,
          supplier,
          merchant: "",
          purchaseOrder: byName ? "" : po,
          invoiceNumber: `${supplierCode(supplier)}-${yymm(start)}`,
          spendCategory: SPEND_CATEGORIES.SC01,
          net: amount,
          serviceStart: start,
          serviceEnd: end,
        });
      }
    } else if (b.kind === "single") {
      const date = resolve(b.date, asOf);
      if (monthIndex(date) <= lastClosed) {
        const s = resolve(b.serviceStart, asOf);
        const e = resolve(b.serviceEnd, asOf);
        const supplier = supplierFor(c, date, asOf);
        push({
          accountingDate: date,
          journalNumber: journal("SI", date),
          journalSource: "Supplier Invoice",
          journalMemo: `${c.title}, ${c.termMonths}-month subscription paid upfront`,
          lineMemo: `${c.title}, ${short(s)} to ${short(e)}`,
          ledgerAccount: software,
          costCenter: cc,
          supplier,
          merchant: "",
          purchaseOrder: po,
          invoiceNumber: `${supplierCode(supplier)}-${yymm(date)}`,
          spendCategory: SPEND_CATEGORIES.SC01,
          net: b.amount,
          serviceStart: s,
          serviceEnd: e,
        });
      }
    } else if (b.kind === "monthly") {
      const since = c.billedSince ? monthIndex(resolve(c.billedSince, asOf)) : firstMonth;
      const until = c.billedUntil ? monthIndex(resolve(c.billedUntil, asOf)) : lastClosed;
      const oldAnnual = b.amount !== undefined ? r(b.amount * 12) : r0;
      let changeMonth = Number.POSITIVE_INFINITY;
      if (signed) {
        changeMonth = monthIndex(resolve(signed.effective, asOf));
        if (c.oldPriceBilledThrough) changeMonth = Math.max(changeMonth, monthIndex(resolve(c.oldPriceBilledThrough, asOf)) + 1);
      }
      let cycleStart = Math.max(since, firstMonth);
      for (let m = Math.max(since, firstMonth); m <= Math.min(until, lastClosed); m++) {
        if (m === changeMonth) cycleStart = m;
        const annual = m >= changeMonth && signed ? signed.r1 : oldAnnual;
        const i = ((m - cycleStart) % 12) + 1;
        const amount = r(r((annual * i) / 12) - r((annual * (i - 1)) / 12));
        const date = fromMonthIndex(m);
        const supplier = supplierFor(c, date, asOf);
        push({
          accountingDate: date,
          journalNumber: journal("SI", date),
          journalSource: "Supplier Invoice",
          journalMemo: `${c.title}, monthly subscription`,
          lineMemo: `${c.title}, ${monthName(date)} ${date.getUTCFullYear()}`,
          ledgerAccount: software,
          costCenter: cc,
          supplier,
          merchant: "",
          purchaseOrder: po,
          invoiceNumber: `${supplierCode(supplier)}-${yymm(date)}`,
          spendCategory: SPEND_CATEGORIES.SC01,
          net: amount,
          serviceStart: date,
          serviceEnd: monthEnd(date),
        });
      }
    } else if (b.kind === "card") {
      for (let m = firstMonth; m <= lastClosed; m++) {
        const date = addDays(fromMonthIndex(m), 24);
        push({
          accountingDate: date,
          journalNumber: journal("CS", date),
          journalSource: "Card Statement",
          journalMemo: `Card statement, ${monthName(date)} ${date.getUTCFullYear()}`,
          lineMemo: b.merchant,
          ledgerAccount: software,
          costCenter: cc,
          supplier: "",
          merchant: b.merchant,
          purchaseOrder: "",
          invoiceNumber: "",
          spendCategory: SPEND_CATEGORIES.SC01,
          net: b.amount,
          serviceStart: null,
          serviceEnd: null,
        });
      }
    } else if (b.kind === "usage") {
      const parts: [string, number][] = [
        ["Compute", 0.62],
        ["Storage", 0.23],
        ["Egress", 0.15],
      ];
      for (let m = firstMonth; m <= lastClosed; m++) {
        const date = addDays(fromMonthIndex(m), 3);
        const service = fromMonthIndex(m - 1);
        const total = b.calendarMonths[service.getUTCMonth()] as number;
        const supplier = supplierFor(c, date, asOf);
        const journalNumber = journal("SI", date);
        let left = total;
        parts.forEach(([name, share], i) => {
          const amount = i === parts.length - 1 ? r(left) : r(total * share);
          left = r(left - amount);
          push({
            accountingDate: date,
            journalNumber,
            journalSource: "Supplier Invoice",
            journalMemo: `${c.title}, usage for ${monthName(service)} ${service.getUTCFullYear()}`,
            lineMemo: `${c.title}, ${name}`,
            ledgerAccount: ledgerAccount("6150"),
            costCenter: cc,
            supplier,
            merchant: "",
            purchaseOrder: po,
            invoiceNumber: `${supplierCode(supplier)}-${yymm(date)}`,
            spendCategory: SPEND_CATEGORIES.SC05,
            net: amount,
            serviceStart: service,
            serviceEnd: monthEnd(service),
          });
        });
      }
    }

    for (const x of c.extraLines) {
      const date = resolve(x.date, asOf);
      if (monthIndex(date) < firstMonth || monthIndex(date) > lastClosed) continue;
      const manual = x.source === "Manual Journal";
      const supplier = manual ? "" : supplierFor(c, date, asOf);
      push({
        accountingDate: date,
        journalNumber: journal(manual ? "MJ" : "SI", date),
        journalSource: x.source,
        journalMemo: `${c.title}: ${x.memo.toLowerCase()}`,
        lineMemo: x.memo,
        ledgerAccount: software,
        costCenter: cc,
        supplier,
        merchant: "",
        purchaseOrder: po,
        invoiceNumber: manual ? "" : `${supplierCode(supplier)}-${yymm(date)}-X`,
        spendCategory: SPEND_CATEGORIES[x.spendCategory],
        net: x.amount,
        serviceStart: null,
        serviceEnd: null,
      });
    }
  }

  // Card spend with no contract: one statement line a month per merchant.
  UNCONTRACTED.cardMerchants.forEach((card, salt) => {
    for (let m = firstMonth; m <= lastClosed; m++) {
      const date = addDays(fromMonthIndex(m), 24);
      push({
        accountingDate: date,
        journalNumber: journal("CS", date),
        journalSource: "Card Statement",
        journalMemo: `Card statement, ${monthName(date)} ${date.getUTCFullYear()}`,
        lineMemo: card.merchant,
        ledgerAccount: software,
        costCenter: costCenterOf(card.department),
        supplier: "",
        merchant: card.merchant,
        purchaseOrder: "",
        invoiceNumber: "",
        spendCategory: SPEND_CATEGORIES.SC01,
        net: seededAmount(m - openMonth, salt + 1, card.low, card.high),
        serviceStart: null,
        serviceEnd: null,
      });
    }
  });

  // One invoice with no PO from a supplier that is not a known vendor.
  {
    const inv = UNCONTRACTED.invoice;
    const date = resolve(inv.date, asOf);
    push({
      accountingDate: date,
      journalNumber: journal("SI", date),
      journalSource: "Supplier Invoice",
      journalMemo: "Developer tool licenses",
      lineMemo: "Annual licenses, engineering team",
      ledgerAccount: software,
      costCenter: costCenterOf(inv.department),
      supplier: inv.supplier,
      merchant: "",
      purchaseOrder: "",
      invoiceNumber: `${supplierCode(inv.supplier)}-${yymm(date)}`,
      spendCategory: SPEND_CATEGORIES.SC01,
      net: inv.amount,
      serviceStart: null,
      serviceEnd: null,
    });
  }

  // Out of scope: consulting, an internal IT recharge and travel. Listed by account, never counted.
  for (let m = firstMonth; m <= lastClosed; m++) {
    const rel = m - openMonth;
    const first = fromMonthIndex(m);
    if ((rel + 300) % 3 === 0) {
      const date = addDays(first, 14);
      push({
        accountingDate: date,
        journalNumber: journal("SI", date),
        journalSource: "Supplier Invoice",
        journalMemo: "Advisory services",
        lineMemo: "Process review, quarterly",
        ledgerAccount: ledgerAccount("6200"),
        costCenter: costCenterOf("Finance"),
        supplier: "ORRIN CONSULTING GROUP LLC",
        merchant: "",
        purchaseOrder: "",
        invoiceNumber: `ORRG-${yymm(date)}`,
        spendCategory: SPEND_CATEGORIES.SC02,
        net: seededAmount(rel, 11, 14000, 22000),
        serviceStart: null,
        serviceEnd: null,
      });
    }
    const recharge = addDays(monthEnd(first), 0);
    push({
      accountingDate: recharge,
      journalNumber: journal("IC", recharge),
      journalSource: "Internal Charge",
      journalMemo: "IT service recharge",
      lineMemo: "Shared IT services, monthly recharge",
      ledgerAccount: ledgerAccount("6300"),
      costCenter: costCenterOf("Engineering"),
      supplier: "",
      merchant: "",
      purchaseOrder: "",
      invoiceNumber: "",
      spendCategory: SPEND_CATEGORIES.SC03,
      net: seededAmount(rel, 12, 8000, 9000),
      serviceStart: null,
      serviceEnd: null,
    });
    const travel: [string, number, number, number][] = [
      ["NORTHWIND AIR", 13, 600, 1900],
      ["HARBOR POINT HOTEL", 14, 400, 1300],
      ["LAKELINE RAIL", 15, 90, 300],
      ["CITYLOOP CABS", 16, 40, 160],
    ];
    for (const [merchant, salt, low, high] of travel) {
      const date = addDays(first, 9 + (salt - 13) * 4);
      push({
        accountingDate: date,
        journalNumber: journal("ER", date),
        journalSource: "Expense Report",
        journalMemo: "Travel expense report",
        lineMemo: merchant,
        ledgerAccount: ledgerAccount("6400"),
        costCenter: costCenterOf("Field Operations"),
        supplier: "",
        merchant,
        purchaseOrder: "",
        invoiceNumber: "",
        spendCategory: SPEND_CATEGORIES.SC04,
        net: seededAmount(rel, salt, low, high),
        serviceStart: null,
        serviceEnd: null,
      });
    }
  }

  out.sort((a, b) => daysBetween(b.accountingDate, a.accountingDate) || a.journalNumber.localeCompare(b.journalNumber));
  return out;
}
