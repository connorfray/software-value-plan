/**
 * Larkfield's 65 contracts. Titles and yearly values were typed by hand from the invented demo
 * portfolio of github.com/connorfray/sam-ask; everything else follows the build defaults or a
 * planted row. Every date is relative to the as-of date, so the plan reads the same on any day.
 */
import type { RelDate } from "../engine/dates.ts";
import { CATEGORY_DEPARTMENT, CATEGORY_OWNER, vendor } from "./company.ts";

/** Units at a price a year: q0 units at p0 each. */
export interface PriceLine {
  name: string;
  /** What one unit is, plural: "seats", "devices", "cores". */
  unit: string;
  q: number;
  p: number;
}

export type Billing =
  /** One invoice on the first day of each term, for the whole term. */
  | { kind: "prepaid" }
  /** One invoice on the 1st of each month, for that month. `amount` overrides the contract's own price. */
  | { kind: "monthly"; amount?: number }
  /** One card statement line a month, with no service dates. */
  | { kind: "card"; merchant: string; amount: number }
  /** A single invoice for a multi-year term. */
  | { kind: "single"; date: RelDate; amount: number; serviceStart: RelDate; serviceEnd: RelDate }
  /** One invoice a year under another name, without a PO, with the term as its service dates. */
  | { kind: "annualByName"; supplier: string }
  /** Usage billed on the 4th for the month before: a fixed amount for each calendar month, January first. */
  | { kind: "usage"; calendarMonths: number[] };

export interface Clause {
  kind: "change of control" | "assignment";
  /** What the clause lets the vendor do, in plain words. */
  effect: string;
  consentOnFile: boolean;
  /** The flag the brief shows when consent is missing. */
  flag?: string;
}

/** A planted line that is not part of the regular billing. */
export interface ExtraLine {
  date: RelDate;
  amount: number;
  memo: string;
  source: "Supplier Invoice" | "Manual Journal";
  spendCategory: "SC01" | "SC06";
}

export interface Contract {
  id: string;
  title: string;
  vendor: string;
  product: string;
  /** The department that holds the contract. */
  department: string;
  reseller: string | null;
  po: string | null;
  owner: string;
  /** Priced lines. Empty for a flat fee. */
  lines: PriceLine[];
  /** The fixed fee a year (F0). A flat-fee contract has only this. */
  fee: number;
  feeLabel: string;
  billing: Billing;
  /** Usage contracts have no fixed price: their run-rate is last year's usage. */
  usage: boolean;
  termStart: RelDate | null;
  termEnd: RelDate;
  termMonths: number;
  /** Months it renews for by itself, or null when it does not auto-renew. */
  autoRenewMonths: number | null;
  noticeDays: number;
  capPercent: number | null;
  /** Units can be cut at renewal. */
  cutAtRenewal: boolean;
  /** Units can be cut at any time. */
  cutAnyTime: boolean;
  clause: Clause | null;
  /** The contract can end for convenience on notice, for an exit fee. */
  convenience: { noticeDays: number; exitFee: number } | null;
  trueUp: { line: string; deployed: number } | null;
  /** The vendor's published list price for one unit a year. */
  listPrice: number | null;
  /** Null: billed at its stated terms since before the 24 months shown. */
  billedSince: RelDate | null;
  /** Null: still billed. */
  billedUntil: RelDate | null;
  /** Earlier terms at another price, newest first. */
  priorPrices: { until: RelDate; annual: number }[];
  extraLines: ExtraLine[];
  /** Supplier names on invoices, when they differ by term: the name used from a date on. */
  supplierNames: { from: RelDate | null; name: string }[];
  /** A written reason a failed baseline check is understood. */
  baselineNote: string | null;
  /** The vendor kept billing the old price through this date after a signed change. */
  oldPriceBilledThrough: RelDate | null;
  /** How the brief names this contract when it drives the change from LTM to run-rate at close. */
  step0Story: string | null;
  /** A short label for the same change, used on a tile. */
  step0Label: string | null;
}

interface Options {
  department?: string;
  reseller?: string;
  lines?: PriceLine[];
  fee?: number;
  feeLabel?: string;
  billing?: Billing;
  usage?: boolean;
  termStart?: RelDate;
  termMonths?: number;
  autoRenewMonths?: number | null;
  capPercent?: number;
  cutAtRenewal?: boolean;
  cutAnyTime?: boolean;
  clause?: Clause;
  convenience?: { noticeDays: number; exitFee: number };
  trueUp?: { line: string; deployed: number };
  listPrice?: number;
  billedSince?: RelDate;
  billedUntil?: RelDate;
  priorPrices?: { until: RelDate; annual: number }[];
  extraLines?: ExtraLine[];
  supplierNames?: { from: RelDate | null; name: string }[];
  noPo?: boolean;
  oldPriceBilledThrough?: RelDate;
  step0Story?: string;
  step0Label?: string;
}

let poCounter = 0;

function make(
  title: string,
  vendorName: string,
  annual: number,
  termEnd: RelDate,
  noticeDays: number,
  options: Options = {},
): Contract {
  const v = vendor(vendorName);
  poCounter += 1;
  const product = title.replace(/ \(.*\)$/, "");
  const deptMatch = / \((.*)\)$/.exec(title);
  const department = options.department ?? (deptMatch ? (deptMatch[1] as string) : CATEGORY_DEPARTMENT[v.category]);
  const lines = options.lines ?? [];
  const fee = options.fee ?? (lines.length === 0 ? annual : 0);
  const priced = lines.reduce((sum, l) => sum + l.q * l.p, 0) + fee;
  if (!options.usage && Math.abs(priced - annual) > 0.005) {
    throw new Error(`${title}: lines and fee add to ${priced}, not ${annual}`);
  }
  return {
    id: title
      .toLowerCase()
      .replace(/[()]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, ""),
    title,
    vendor: vendorName,
    product,
    department: department as string,
    reseller: options.reseller ?? null,
    po: options.noPo ? null : `PO-LG-${String(poCounter).padStart(4, "0")}`,
    owner: CATEGORY_OWNER[v.category] as string,
    lines,
    fee,
    feeLabel: options.feeLabel ?? (lines.length === 0 ? "flat fee" : "fixed fee"),
    billing: options.billing ?? (annual >= 20000 ? { kind: "prepaid" } : { kind: "monthly" }),
    usage: options.usage ?? false,
    termStart: options.termStart ?? null,
    termEnd,
    termMonths: options.termMonths ?? 12,
    autoRenewMonths: options.autoRenewMonths === undefined ? 12 : options.autoRenewMonths,
    noticeDays,
    capPercent: options.capPercent ?? null,
    cutAtRenewal: options.cutAtRenewal ?? false,
    cutAnyTime: options.cutAnyTime ?? false,
    clause: options.clause ?? null,
    convenience: options.convenience ?? null,
    trueUp: options.trueUp ?? null,
    listPrice: options.listPrice ?? null,
    billedSince: options.billedSince ?? null,
    billedUntil: options.billedUntil ?? null,
    priorPrices: options.priorPrices ?? [],
    extraLines: options.extraLines ?? [],
    supplierNames: options.supplierNames ?? [],
    baselineNote: null,
    oldPriceBilledThrough: options.oldPriceBilledThrough ?? null,
    step0Story: options.step0Story ?? null,
    step0Label: options.step0Label ?? null,
  };
}

const end = (month: number): RelDate => ({ month, d: "end" });
const first = (month: number): RelDate => ({ month, d: 1 });

export const CONTRACTS: Contract[] = [
  make("Quillstream Docs Enterprise", "Quillstream", 186400, end(20), 90, {
    reseller: "Corvane Licensing",
    termStart: first(-15),
    termMonths: 36,
    billing: { kind: "single", date: first(-15), amount: 559200, serviceStart: first(-15), serviceEnd: end(20) },
    clause: { kind: "assignment", effect: "Assignment on a sale needs the vendor's consent", consentOnFile: true },
  }),
  make("Quillstream Sign", "Quillstream", 27500, end(4), 30),
  make("Quillstream Forms", "Quillstream", 54400, end(7), 60, {
    lines: [{ name: "Creators", unit: "creators", q: 160, p: 340 }],
  }),
  make("Brightwater ERP Cloud", "Brightwater Software", 412000, end(8), 90, {
    lines: [{ name: "Users", unit: "users", q: 600, p: 500 }],
    fee: 112000,
    feeLabel: "platform fee",
    termStart: first(-3),
    capPercent: 7,
    cutAtRenewal: true,
    clause: {
      kind: "change of control",
      effect: "The vendor may reprice on a change of control",
      consentOnFile: false,
      flag: "Change of control triggered at close, no consent on file: the vendor may reprice now. Get the written waiver in this renewal.",
    },
    supplierNames: [
      { from: null, name: "BRIGHTWATER SOFTWARE INC" },
      { from: first(-3), name: "BRIGHTWATER CLOUD SERVICES LTD" },
    ],
  }),
  make("Brightwater Payroll", "Brightwater Software", 96300, end(5), 60),
  make("Tessaly CRM", "Tessaly", 228000, end(5), 60, {
    reseller: "Corvane Licensing",
    lines: [{ name: "Users", unit: "seats", q: 950, p: 240 }],
    termStart: first(-6),
    capPercent: 5,
    cutAtRenewal: true,
    clause: { kind: "assignment", effect: "Assignment on a sale needs the vendor's consent", consentOnFile: true },
    listPrice: 311,
  }),
  make("Tessaly Service Hub", "Tessaly", 18600, end(6), 90),
  make("Tessaly Insights", "Tessaly", 4600, end(7), 30),
  make("Ostrava Assistant Enterprise", "Ostrava AI", 440640, end(6), 30, {
    lines: [
      { name: "Standard", unit: "seats", q: 1180, p: 288 },
      { name: "Premium", unit: "seats", q: 140, p: 720 },
    ],
    billing: { kind: "monthly" },
    termStart: first(-5),
    billedSince: first(-5),
    trueUp: { line: "Standard", deployed: 1250 },
    step0Story: "the AI assistant rollout",
    step0Label: "AI assistant",
  }),
  make("Pennant BI Server", "Pennant Analytics", 99800, end(8), 60),
  make("Pennant Viewer", "Pennant Analytics", 2750, end(9), 90),
  make("Pennant Data Prep", "Pennant Analytics", 9800, end(10), 30),
  make("Voxmere Meetings", "Voxmere", 6850, end(11), 60),
  make("Voxmere Phone", "Voxmere", 7800, end(4), 90),
  make("Voxmere Rooms", "Voxmere", 2900, end(5), 30),
  make("Ironbark Endpoint", "Ironbark Security", 143160, { day: 68 }, 60, {
    lines: [{ name: "Devices", unit: "devices", q: 2100, p: 68 }],
    fee: 360,
    feeLabel: "console fee",
    billing: { kind: "monthly" },
  }),
  make("Ironbark Identity Guard", "Ironbark Security", 64000, end(6), 60, {
    lines: [{ name: "Users", unit: "users", q: 400, p: 160 }],
    billing: { kind: "monthly" },
    cutAnyTime: true,
  }),
  make("Ironbark Vault", "Ironbark Security", 3340, end(7), 60),
  make("Kestrel Backup", "Kestrelware", 88400, end(8), 120, {
    reseller: "Meridian Stack Partners",
    extraLines: [
      { date: { month: -7, d: 18 }, amount: -2400, memo: "Credit for a duplicate invoice", source: "Manual Journal", spendCategory: "SC01" },
    ],
  }),
  make("Kestrel Backup (Facilities)", "Kestrelware", 12600, end(9), 90),
  make("Kestrel Archive", "Kestrelware", 4200, end(10), 30),
  make("Lumenfold Design Suite", "Lumenfold", 51300, end(11), 60),
  make("Lumenfold Design Suite (Marketing)", "Lumenfold", 16500, end(4), 90),
  make("Sablepoint HRIS", "Sablepoint", 264000, end(7), 90, {
    termStart: first(-4),
    capPercent: 5,
    clause: { kind: "change of control", effect: "The vendor may end the contract on a change of control", consentOnFile: true },
    priorPrices: [{ until: end(-5), annual: 251500 }],
  }),
  make("Sablepoint Learning", "Sablepoint", 3700, end(5), 30),
  make("Cinderpath Project Boards", "Cinderpath", 31800, end(-4), 60, {
    billing: { kind: "monthly" },
    billedUntil: end(-4),
    autoRenewMonths: null,
  }),
  make("Marrowstone Warehouse", "Marrowstone Data", 138000, end(3), 30, {
    lines: [{ name: "Cores", unit: "cores", q: 60, p: 2300 }],
    trueUp: { line: "Cores", deployed: 72 },
  }),
  make("Marrowstone Pipelines", "Marrowstone Data", 18600, end(6), 90),
  make("Marrowstone Catalog", "Marrowstone Data", 25900, end(7), 30),
  make("Wrenfield ITSM", "Wrenfield Systems", 118500, end(8), 60, {
    lines: [{ name: "Agents", unit: "agents", q: 150, p: 790 }],
    billing: { kind: "monthly" },
    oldPriceBilledThrough: end(-1),
  }),
  make("Wrenfield Asset Discovery", "Wrenfield Systems", 29000, end(9), 90),
  make("Wrenfield Patch Manager", "Wrenfield Systems", 22200, end(10), 30),
  make("Althea Wellness Portal", "Althea Health Tech", 10600, end(11), 60),
  make("Driftline Fleet Tracker", "Driftline", 4100, end(4), 60),
  make("Glasswing Survey", "Glasswing Labs", 63400, end(9), 90, {
    lines: [{ name: "Creators", unit: "creators", q: 200, p: 250 }],
    fee: 13400,
    feeLabel: "platform fee",
  }),
  make("Tamarind Compute", "Tamarind Cloud", 154000, end(5), 30, {
    usage: true,
    fee: 0,
    feeLabel: "usage",
    billing: {
      kind: "usage",
      calendarMonths: [12480, 12160, 12720, 12560, 12880, 12640, 13040, 13280, 12960, 13120, 13200, 12960],
    },
  }),
  make("Tamarind Object Storage", "Tamarind Cloud", 1800, end(6), 60),
  make("Feldspar Contract Vault", "Feldspar Legal", 46800, end(7), 90),
  make("Feldspar eDiscovery", "Feldspar Legal", 1800, end(8), 30),
  make("Osprey Email Protection", "Osprey Mail", 11500, end(9), 60, {
    billing: { kind: "annualByName", supplier: "OSPRAY MAIL LLC" },
    noPo: true,
  }),
  make("Osprey Domain Shield", "Osprey Mail", 5700, end(10), 90),
  make("Bellwether Statistical Desktop", "Bellwether Stats", 5800, end(11), 30, {
    lines: [{ name: "Seats", unit: "seats", q: 10, p: 580 }],
  }),
  make("Bellwether Statistical Desktop (Research)", "Bellwether Stats", 36200, end(6), 30, {
    lines: [{ name: "Seats", unit: "seats", q: 40, p: 905 }],
  }),
  make("Runehall Password Manager", "Runehall", 7400, end(4), 60),
  make("Saffron Contact Center", "Saffron Desk", 55000, { day: 60 }, 90, {
    reseller: "Fennick Software Supply",
    lines: [{ name: "Agents", unit: "agents", q: 110, p: 500 }],
    billing: { kind: "monthly" },
  }),
  make("Tidewell Marketing Automation", "Tidewell", 8800, end(5), 90),
  make("Tidewell Events", "Tidewell", 14100, end(6), 90),
  make("Graniteview Facilities Manager", "Graniteview", 4300, end(7), 30),
  make("Mossgate Code Hosting", "Mossgate", 73400, end(8), 60),
  make("Mossgate CI Minutes", "Mossgate", 2000, end(9), 90),
  make("Elmhurst Translation Memory", "Elmhurst Translate", 10700, end(10), 30),
  make("Hollowell Managed Print", "Hollowell Print", 123700, { day: 34 }, 60, {
    lines: [{ name: "Devices", unit: "devices", q: 141, p: 830 }],
    fee: 6670,
    feeLabel: "service fee",
    billing: { kind: "monthly" },
  }),
  make("Quartzline Database Enterprise", "Quartzline", 164500, { day: 24 }, 60, {
    lines: [{ name: "Cores", unit: "cores", q: 250, p: 610 }],
    fee: 12000,
    feeLabel: "support",
    billing: { kind: "monthly" },
  }),
  make("Fernbank Compliance Training", "Fernbank Learning", 4000, end(11), 90),
  make("Skerry SD-WAN", "Skerry Networks", 141500, end(49), 90, {
    reseller: "Fennick Software Supply",
    billing: { kind: "monthly" },
    termStart: first(-10),
    termMonths: 60,
  }),
  make("Skerry Wi-Fi Cloud", "Skerry Networks", 8900, end(4), 30),
  make("Brindle Digital Signage", "Brindle Sign", 6600, end(5), 60),
  make("Aldertree Knowledge Base", "Aldertree", 56200, end(9), 60, {
    lines: [{ name: "Seats", unit: "seats", q: 400, p: 140.5 }],
    billing: { kind: "monthly", amount: 4950 },
  }),
  make("Lowmoor Whiteboard", "Lowmoor", 2340, end(6), 90, {
    billing: { kind: "card", merchant: "LOWMOOR*WHITEBOARD", amount: 195 },
    noPo: true,
  }),
  make("Cobaltine API Gateway", "Cobaltine", 41200, end(7), 30),
  make("Emberwick Video Hosting", "Emberwick", 141400, end(-1), 60, {
    termStart: first(-12),
  }),
  make("Harrowgate Vendor Risk", "Harrowgate Risk", 108500, end(8), 90, {
    billing: { kind: "monthly" },
    convenience: { noticeDays: 90, exitFee: 27125 },
  }),
  make("Linden Shift Planner", "Linden Scheduling", 67900, end(9), 30, {
    extraLines: [
      { date: { month: -9, d: 12 }, amount: 6000, memo: "Implementation fee", source: "Supplier Invoice", spendCategory: "SC06" },
    ],
  }),
  make("Starling Transcription", "Starling Notes", 50400, end(4), 60, {
    reseller: "Corvane Licensing",
    lines: [{ name: "Users", unit: "users", q: 210, p: 240 }],
  }),
  make("Thornbury Reference Manager", "Thornbury", 45200, end(10), 60),
];

export function contract(id: string): Contract {
  const found = CONTRACTS.find((c) => c.id === id);
  if (!found) throw new Error(`unknown contract ${id}`);
  return found;
}

/** Card spend in 6100 with no contract, and one invoice without a PO. Amounts come from a seeded generator. */
export const UNCONTRACTED = {
  cardMerchants: [
    { merchant: "PIXELRY", low: 170, high: 310, department: "Marketing" },
    { merchant: "TOOLBENCH STORE", low: 110, high: 230, department: "Engineering" },
    { merchant: "FIELDKIT APPS", low: 80, high: 170, department: "Field Operations" },
  ],
  invoice: { supplier: "DELLWOOD TOOLS", date: { month: -8, d: 9 } as RelDate, amount: 2186.4, department: "Engineering" },
};
