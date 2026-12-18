/**
 * Copied from github.com/connorfray/sam-demo-company at commit 7c5dcdfe5946c4e5d80759ec0b1a150d873fc2b0, company.json.
 * MIT License, Copyright (c) 2026 Connor Fray. Subset typed by hand, with cost centers, ledger codes and supplier names added.
 */

export const COMPANY = {
  name: "Larkfield Group",
  short: "Larkfield",
  description: "A fictional mid-size professional services and logistics company, about 4,200 employees.",
  employees: 4200,
  fiscalYearStartMonth: 7,
} as const;

export interface Department {
  name: string;
  costCenter: string;
}

/** One cost center per department, CC100 to CC210. */
export const DEPARTMENTS: Department[] = [
  { name: "Finance", costCenter: "CC100" },
  { name: "People Operations", costCenter: "CC110" },
  { name: "Engineering", costCenter: "CC120" },
  { name: "Field Operations", costCenter: "CC130" },
  { name: "Marketing", costCenter: "CC140" },
  { name: "Legal", costCenter: "CC150" },
  { name: "Customer Care", costCenter: "CC160" },
  { name: "Data and Analytics", costCenter: "CC170" },
  { name: "Facilities", costCenter: "CC180" },
  { name: "Security", costCenter: "CC190" },
  { name: "Sales", costCenter: "CC200" },
  { name: "Research", costCenter: "CC210" },
];

export function costCenterOf(department: string): string {
  const found = DEPARTMENTS.find((d) => d.name === department);
  if (!found) throw new Error(`no cost center for department ${department}`);
  return found.costCenter;
}

export interface Person {
  name: string;
  role: string;
  org: string;
  side: "internal" | "vendor";
}

/** Owners are Larkfield's own people. Vendor contacts sit on the vendor side. */
export const PEOPLE: Person[] = [
  { name: "Dana Whitlock", role: "Software Asset Manager", org: "Larkfield", side: "internal" },
  { name: "Priya Raman", role: "IT Procurement Lead", org: "Larkfield", side: "internal" },
  { name: "Marcus Oyelaran", role: "Director of IT Operations", org: "Larkfield", side: "internal" },
  { name: "Elena Brandt", role: "Contracts Counsel", org: "Larkfield", side: "internal" },
  { name: "Tomas Reyes", role: "Finance Business Partner", org: "Larkfield", side: "internal" },
  { name: "Joon-ho Park", role: "Security Architect", org: "Larkfield", side: "internal" },
  { name: "Amara Diallo", role: "Head of Data and Analytics", org: "Larkfield", side: "internal" },
  { name: "Ingrid Solheim", role: "Service Desk Manager", org: "Larkfield", side: "internal" },
  { name: "Caleb Nwosu", role: "Account Executive", org: "Quillstream", side: "vendor" },
  { name: "Sofia Marchetti", role: "Renewals Manager", org: "Brightwater Software", side: "vendor" },
  { name: "Hannah Lindqvist", role: "Customer Success Manager", org: "Tessaly", side: "vendor" },
  { name: "Rafael Dominguez", role: "Reseller Account Manager", org: "Corvane Licensing", side: "vendor" },
  { name: "Yuki Tanabe", role: "Enterprise Account Director", org: "Ostrava AI", side: "vendor" },
];

export function person(name: string): Person {
  const found = PEOPLE.find((p) => p.name === name);
  if (!found) throw new Error(`unknown person ${name}`);
  return found;
}

export interface Reseller {
  name: string;
  /** The name on its invoices. */
  supplierName: string;
}

export const RESELLERS: Reseller[] = [
  { name: "Corvane Licensing", supplierName: "CORVANE LICENSING LLC" },
  { name: "Meridian Stack Partners", supplierName: "MERIDIAN STACK PARTNERS INC" },
  { name: "Fennick Software Supply", supplierName: "FENNICK SOFTWARE SUPPLY LTD" },
];

export function reseller(name: string): Reseller {
  const found = RESELLERS.find((r) => r.name === name);
  if (!found) throw new Error(`unknown reseller ${name}`);
  return found;
}

export interface Vendor {
  /** The publisher's name. */
  name: string;
  category: string;
  /** The name on its own invoices. */
  supplierName: string;
  /** Other names that mean this vendor on an invoice or card statement. */
  aliases: string[];
}

export const VENDORS: Vendor[] = [
  { name: "Quillstream", category: "Productivity", supplierName: "QUILLSTREAM INC", aliases: [] },
  {
    name: "Brightwater Software",
    category: "Finance",
    supplierName: "BRIGHTWATER SOFTWARE INC",
    aliases: ["BRIGHTWATER SOFTWARE INC", "BRIGHTWATER CLOUD SERVICES LTD"],
  },
  { name: "Tessaly", category: "Sales", supplierName: "TESSALY INC", aliases: [] },
  { name: "Ostrava AI", category: "AI", supplierName: "OSTRAVA AI INC", aliases: [] },
  { name: "Pennant Analytics", category: "Data", supplierName: "PENNANT ANALYTICS LLC", aliases: [] },
  { name: "Voxmere", category: "Collaboration", supplierName: "VOXMERE LTD", aliases: [] },
  { name: "Ironbark Security", category: "Security", supplierName: "IRONBARK SECURITY CORP", aliases: [] },
  { name: "Kestrelware", category: "Infrastructure", supplierName: "KESTRELWARE INC", aliases: [] },
  { name: "Lumenfold", category: "Creative", supplierName: "LUMENFOLD LLC", aliases: [] },
  { name: "Sablepoint", category: "People", supplierName: "SABLEPOINT INC", aliases: [] },
  { name: "Cinderpath", category: "Productivity", supplierName: "CINDERPATH LTD", aliases: [] },
  { name: "Marrowstone Data", category: "Data", supplierName: "MARROWSTONE DATA INC", aliases: [] },
  { name: "Wrenfield Systems", category: "IT", supplierName: "WRENFIELD SYSTEMS LLC", aliases: [] },
  { name: "Althea Health Tech", category: "People", supplierName: "ALTHEA HEALTH TECH INC", aliases: [] },
  { name: "Driftline", category: "Operations", supplierName: "DRIFTLINE CORP", aliases: [] },
  { name: "Glasswing Labs", category: "Research", supplierName: "GLASSWING LABS INC", aliases: [] },
  { name: "Tamarind Cloud", category: "Infrastructure", supplierName: "TAMARIND CLOUD LLC", aliases: [] },
  { name: "Feldspar Legal", category: "Legal", supplierName: "FELDSPAR LEGAL LTD", aliases: [] },
  { name: "Osprey Mail", category: "Security", supplierName: "OSPREY MAIL INC", aliases: ["OSPRAY MAIL"] },
  { name: "Bellwether Stats", category: "Research", supplierName: "BELLWETHER STATS INC", aliases: [] },
  { name: "Runehall", category: "Security", supplierName: "RUNEHALL LTD", aliases: [] },
  { name: "Saffron Desk", category: "Customer Care", supplierName: "SAFFRON DESK INC", aliases: [] },
  { name: "Tidewell", category: "Marketing", supplierName: "TIDEWELL INC", aliases: [] },
  { name: "Graniteview", category: "Facilities", supplierName: "GRANITEVIEW LLC", aliases: [] },
  { name: "Mossgate", category: "Engineering", supplierName: "MOSSGATE INC", aliases: [] },
  { name: "Elmhurst Translate", category: "Productivity", supplierName: "ELMHURST TRANSLATE LTD", aliases: [] },
  { name: "Hollowell Print", category: "Facilities", supplierName: "HOLLOWELL PRINT INC", aliases: [] },
  { name: "Quartzline", category: "Infrastructure", supplierName: "QUARTZLINE CORP", aliases: [] },
  { name: "Fernbank Learning", category: "People", supplierName: "FERNBANK LEARNING LLC", aliases: [] },
  { name: "Skerry Networks", category: "Infrastructure", supplierName: "SKERRY NETWORKS INC", aliases: [] },
  { name: "Brindle Sign", category: "Marketing", supplierName: "BRINDLE SIGN LTD", aliases: [] },
  { name: "Aldertree", category: "Customer Care", supplierName: "ALDERTREE INC", aliases: [] },
  { name: "Lowmoor", category: "Collaboration", supplierName: "LOWMOOR INC", aliases: ["LOWMOOR WHITEBOARD"] },
  { name: "Cobaltine", category: "Engineering", supplierName: "COBALTINE LLC", aliases: [] },
  { name: "Emberwick", category: "Marketing", supplierName: "EMBERWICK INC", aliases: [] },
  { name: "Harrowgate Risk", category: "Security", supplierName: "HARROWGATE RISK LLC", aliases: [] },
  { name: "Linden Scheduling", category: "Operations", supplierName: "LINDEN SCHEDULING INC", aliases: [] },
  { name: "Starling Notes", category: "AI", supplierName: "STARLING NOTES INC", aliases: [] },
  { name: "Thornbury", category: "Research", supplierName: "THORNBURY LTD", aliases: [] },
];

export function vendor(name: string): Vendor {
  const found = VENDORS.find((v) => v.name === name);
  if (!found) throw new Error(`unknown vendor ${name}`);
  return found;
}

/** The department that holds a vendor category's contracts, when the title names none. */
export const CATEGORY_DEPARTMENT: Record<string, string> = {
  Productivity: "Engineering",
  Finance: "Finance",
  Sales: "Sales",
  AI: "Data and Analytics",
  Data: "Data and Analytics",
  Collaboration: "Engineering",
  Security: "Security",
  Infrastructure: "Engineering",
  Creative: "Marketing",
  People: "People Operations",
  IT: "Engineering",
  Operations: "Field Operations",
  Research: "Research",
  Legal: "Legal",
  "Customer Care": "Customer Care",
  Marketing: "Marketing",
  Facilities: "Facilities",
  Engineering: "Engineering",
};

/** The internal owner of a vendor category's contracts. */
export const CATEGORY_OWNER: Record<string, string> = {
  Productivity: "Ingrid Solheim",
  Finance: "Tomas Reyes",
  Sales: "Tomas Reyes",
  AI: "Amara Diallo",
  Data: "Amara Diallo",
  Collaboration: "Ingrid Solheim",
  Security: "Joon-ho Park",
  Infrastructure: "Marcus Oyelaran",
  Creative: "Tomas Reyes",
  People: "Ingrid Solheim",
  IT: "Ingrid Solheim",
  Operations: "Marcus Oyelaran",
  Research: "Amara Diallo",
  Legal: "Elena Brandt",
  "Customer Care": "Ingrid Solheim",
  Marketing: "Tomas Reyes",
  Facilities: "Marcus Oyelaran",
  Engineering: "Marcus Oyelaran",
};

export interface LedgerAccount {
  code: string;
  name: string;
  inScope: boolean;
}

export const LEDGER_ACCOUNTS: LedgerAccount[] = [
  { code: "6100", name: "Software Subscriptions", inScope: true },
  { code: "6150", name: "Cloud Hosting", inScope: true },
  { code: "6200", name: "Consulting Services", inScope: false },
  { code: "6300", name: "Internal Recharges", inScope: false },
  { code: "6400", name: "Travel", inScope: false },
];

export function ledgerAccount(code: string): string {
  const found = LEDGER_ACCOUNTS.find((a) => a.code === code);
  if (!found) throw new Error(`unknown ledger account ${code}`);
  return `${found.code}:${found.name}`;
}

export const SPEND_CATEGORIES = {
  SC01: "Software Subscription (SC01)",
  SC02: "Consulting Services (SC02)",
  SC03: "Internal Recharge (SC03)",
  SC04: "Travel (SC04)",
  SC05: "Cloud Hosting (SC05)",
  SC06: "Software Implementation (SC06)",
} as const;

/** Spend categories that hold one-time items rather than run-rate. */
export const ONE_TIME_CATEGORIES: string[] = [SPEND_CATEGORIES.SC06];

export const JOURNAL_SOURCES = ["Supplier Invoice", "Expense Report", "Card Statement", "Internal Charge", "Manual Journal"] as const;
export type JournalSource = (typeof JOURNAL_SOURCES)[number];
