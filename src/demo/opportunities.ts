/**
 * The 14 savings opportunities in the plan. S is a yearly amount. Items at validated or above
 * carry sourced, dated evidence and an owner-agreed date; signed items also carry a contract reference.
 */
import type { RelDate } from "../engine/dates.ts";

export type Stage = "identified" | "validated" | "contracted" | "realized";
export const STAGES: Stage[] = ["identified", "validated", "contracted", "realized"];

export type CaseName = "low" | "base" | "high";
export const CASES: CaseName[] = ["low", "base", "high"];

/** One case's target terms. Lines not named keep today's units and price. */
export interface CaseTerms {
  /** Retire the contract. */
  eliminate?: boolean;
  lines?: { name: string; q?: number; p?: number }[];
  /** The target fixed fee (F1). Defaults to today's. */
  fee?: number;
  /** Units added to the receiving line, for a consolidation. */
  addedUnits?: number;
  /** How the case reads, for example "680 × $228". */
  label: string;
}

export interface Evidence {
  date: RelDate;
  source: string;
  text: string;
}

export interface OneTimeCost {
  kind: "migration" | "exit fee" | "double-running" | "other";
  label: string;
  amount: number;
  date: RelDate;
}

export interface Credit {
  kind: "free months" | "service credit" | "first-year discount";
  label: string;
  amount: number;
}

export interface Opportunity {
  id: string;
  contractId: string;
  title: string;
  markedStage: Stage;
  owner: string;
  evidence: Evidence[];
  ownerAgreed: RelDate | null;
  cases: Record<CaseName, CaseTerms>;
  /** Retire this contract into a line of another contract from a date. */
  consolidation: { into: string; line: string; start: RelDate } | null;
  signed: {
    date: RelDate;
    effective: RelDate;
    reference: string;
    /** A renewal starts a new term at its effective date. */
    renewal: boolean;
    termMonths: number;
  } | null;
  /** The vendor's first quote at today's scope: a price per line a year, and a fee. */
  firstQuote: { lines: { name: string; p: number }[]; fee?: number; text: string } | null;
  costs: OneTimeCost[];
  credits: Credit[];
  prepayOffer: { years: number; discount: number; accepted: boolean } | null;
  /** How the brief's summary names this item, when it is the one worth naming. */
  briefNote?: string;
}

const day = (n: number): RelDate => ({ day: n });

export const OPPORTUNITIES: Opportunity[] = [
  {
    id: "OP-01",
    contractId: "tessaly-crm",
    title: "Tessaly CRM at renewal: cut unused seats and reprice",
    markedStage: "validated",
    owner: "Priya Raman",
    evidence: [
      { date: day(-21), source: "Tessaly admin console, active users in 90 days", text: "950 seats paid, 612 active in the last 90 days." },
      { date: day(-30), source: "Corvane renewal quote TQ-1", text: 'First quote: 950 seats at $252, sold as "30% off list".' },
      { date: day(-9), source: "Corvane renewal quote TQ-2", text: "Reduced quote: 680 seats for $178,160." },
    ],
    ownerAgreed: day(-14),
    cases: {
      low: { lines: [{ name: "Users", q: 720, p: 236 }], label: "720 × $236" },
      base: { lines: [{ name: "Users", q: 680, p: 228 }], label: "680 × $228" },
      high: { lines: [{ name: "Users", q: 640, p: 220 }], label: "640 × $220" },
    },
    consolidation: null,
    signed: null,
    firstQuote: { lines: [{ name: "Users", p: 252 }], text: "950 × $252" },
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-02",
    contractId: "brightwater-erp-cloud",
    title: "Brightwater ERP Cloud at renewal: trim users, lower the rate and the platform fee",
    markedStage: "identified",
    owner: "Tomas Reyes",
    evidence: [
      { date: day(-25), source: "Brightwater renewal quote BW-R1", text: "First quote: $535 a user and a $119,840 platform fee." },
      { date: day(-25), source: "Brightwater renewal quote BW-R1", text: "Offer: 3 years paid upfront at 5% off. Not accepted." },
    ],
    ownerAgreed: null,
    cases: {
      low: { lines: [{ name: "Users", q: 600, p: 500 }], fee: 112000, label: "600 × $500 + $112,000" },
      base: { lines: [{ name: "Users", q: 590, p: 490 }], fee: 100000, label: "590 × $490 + $100,000" },
      high: { lines: [{ name: "Users", q: 580, p: 475 }], fee: 95000, label: "580 × $475 + $95,000" },
    },
    consolidation: null,
    signed: null,
    firstQuote: { lines: [{ name: "Users", p: 535 }], fee: 119840, text: "$535 a user + $119,840" },
    costs: [],
    credits: [],
    prepayOffer: { years: 3, discount: 0.05, accepted: false },
  },
  {
    id: "OP-03",
    contractId: "ostrava-assistant-enterprise",
    title: "Ostrava Assistant at renewal: true up Standard, cut idle Premium, reprice Standard",
    markedStage: "identified",
    owner: "Marcus Oyelaran",
    evidence: [
      { date: day(-18), source: "Ostrava admin usage export", text: "61 of 140 Premium users active in the last 90 days." },
      { date: day(-18), source: "Ostrava license report", text: "1,250 Standard seats deployed against 1,180 paid." },
      { date: day(-16), source: "Ostrava renewal quote OS-R1", text: "First quote: Standard $300, Premium $720." },
    ],
    ownerAgreed: null,
    cases: {
      low: { lines: [{ name: "Standard", q: 1250, p: 288 }, { name: "Premium", q: 100, p: 720 }], label: "Standard 1,250 × $288, Premium 100 × $720" },
      base: { lines: [{ name: "Standard", q: 1250, p: 276 }, { name: "Premium", q: 80, p: 720 }], label: "Standard 1,250 × $276, Premium 80 × $720" },
      high: { lines: [{ name: "Standard", q: 1250, p: 264 }, { name: "Premium", q: 61, p: 720 }], label: "Standard 1,250 × $264, Premium 61 × $720" },
    },
    consolidation: null,
    signed: null,
    firstQuote: { lines: [{ name: "Standard", p: 300 }, { name: "Premium", p: 720 }], text: "Standard $300, Premium $720" },
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-04",
    contractId: "starling-transcription",
    title: "Retire Starling Transcription, which the Ostrava assistant already covers",
    markedStage: "validated",
    owner: "Dana Whitlock",
    evidence: [
      { date: day(-28), source: "Feature check by the Software Asset Manager", text: "The Ostrava assistant transcribes and summarizes meetings for every Starling user." },
      { date: day(-20), source: "Starling archive export quote", text: "A one-time archive export costs $4,000." },
    ],
    ownerAgreed: day(-10),
    cases: {
      low: { lines: [{ name: "Users", q: 40 }], label: "keep 40 users" },
      base: { eliminate: true, label: "retire" },
      high: { eliminate: true, label: "retire" },
    },
    consolidation: null,
    signed: null,
    firstQuote: null,
    costs: [{ kind: "other", label: "Starling archive export", amount: 4000, date: { month: 4, d: 1 } }],
    credits: [],
    prepayOffer: null,
    briefNote: "a transcription tool the assistant already covers",
  },
  {
    id: "OP-05",
    contractId: "quillstream-forms",
    title: "Move Quillstream Forms into Glasswing Survey",
    markedStage: "identified",
    owner: "Dana Whitlock",
    evidence: [
      { date: day(-26), source: "Quillstream admin report", text: "Forms creators active in the last 90 days, and the forms they own, fit Glasswing's builder." },
      { date: day(-19), source: "Migration estimate", text: "Moving the forms and their data costs $18,000 once." },
    ],
    ownerAgreed: null,
    cases: {
      low: { eliminate: true, addedUnits: 60, label: "+60 creators at $250" },
      base: { eliminate: true, addedUnits: 48, label: "+48 creators at $250" },
      high: { eliminate: true, addedUnits: 40, label: "+40 creators at $250" },
    },
    consolidation: { into: "glasswing-survey", line: "Creators", start: { month: 5, d: 1 } },
    signed: null,
    firstQuote: null,
    costs: [{ kind: "migration", label: "Forms migration", amount: 18000, date: { month: 5, d: 1 } }],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-06",
    contractId: "ironbark-endpoint",
    title: "Ironbark Endpoint: pay only for devices that report",
    markedStage: "validated",
    owner: "Joon-ho Park",
    evidence: [{ date: day(-12), source: "Ironbark console device report", text: "1,862 devices reporting in the last 30 days, against 2,100 paid." }],
    ownerAgreed: day(-8),
    cases: {
      low: { lines: [{ name: "Devices", q: 2000 }], label: "2,000 devices" },
      base: { lines: [{ name: "Devices", q: 1950 }], label: "1,950 devices" },
      high: { lines: [{ name: "Devices", q: 1900 }], label: "1,900 devices" },
    },
    consolidation: null,
    signed: null,
    firstQuote: null,
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-07",
    contractId: "hollowell-managed-print",
    title: "Hollowell Managed Print: return idle devices",
    markedStage: "identified",
    owner: "Marcus Oyelaran",
    evidence: [{ date: day(-40), source: "Hollowell print volume report", text: "31 devices printed nothing in the last 90 days." }],
    ownerAgreed: null,
    cases: {
      low: { lines: [{ name: "Devices", q: 121 }], label: "121 devices" },
      base: { lines: [{ name: "Devices", q: 111 }], label: "111 devices" },
      high: { lines: [{ name: "Devices", q: 106 }], label: "106 devices" },
    },
    consolidation: null,
    signed: null,
    firstQuote: null,
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-08",
    contractId: "ironbark-identity-guard",
    title: "Ironbark Identity Guard: cut unused users mid-term",
    markedStage: "realized",
    owner: "Joon-ho Park",
    evidence: [{ date: { month: -2, d: 12 }, source: "Identity Guard sign-in report", text: "65 users had not signed in for 90 days." }],
    ownerAgreed: { month: -2, d: 14 },
    cases: {
      low: { lines: [{ name: "Users", q: 335 }], label: "335 × $160" },
      base: { lines: [{ name: "Users", q: 335 }], label: "335 × $160" },
      high: { lines: [{ name: "Users", q: 335 }], label: "335 × $160" },
    },
    consolidation: null,
    signed: { date: { month: -2, d: 20 }, effective: { month: -1, d: 1 }, reference: "Ironbark change order IB-CO-7", renewal: false, termMonths: 12 },
    firstQuote: null,
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-09",
    contractId: "wrenfield-itsm",
    title: "Wrenfield ITSM: early renewal at a lower rate",
    markedStage: "realized",
    owner: "Ingrid Solheim",
    evidence: [{ date: { month: -2, d: 9 }, source: "Wrenfield renewal offer", text: "Renew a year early at $711 an agent." }],
    ownerAgreed: { month: -2, d: 16 },
    cases: {
      low: { lines: [{ name: "Agents", q: 150, p: 711 }], label: "150 × $711" },
      base: { lines: [{ name: "Agents", q: 150, p: 711 }], label: "150 × $711" },
      high: { lines: [{ name: "Agents", q: 150, p: 711 }], label: "150 × $711" },
    },
    consolidation: null,
    signed: { date: { month: -2, d: 24 }, effective: { month: -1, d: 1 }, reference: "Wrenfield order WF-RN-3", renewal: true, termMonths: 12 },
    firstQuote: null,
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-10",
    contractId: "quartzline-database-enterprise",
    title: "Quartzline Database renewal: fewer cores, lower rate and support",
    markedStage: "contracted",
    owner: "Marcus Oyelaran",
    evidence: [{ date: day(-10), source: "Quartzline renewal order QZ-RN-5", text: "Renewed at 230 cores for $590 each plus $9,800 support." }],
    ownerAgreed: day(-15),
    cases: {
      low: { lines: [{ name: "Cores", q: 230, p: 590 }], fee: 9800, label: "230 × $590 + $9,800" },
      base: { lines: [{ name: "Cores", q: 230, p: 590 }], fee: 9800, label: "230 × $590 + $9,800" },
      high: { lines: [{ name: "Cores", q: 230, p: 590 }], fee: 9800, label: "230 × $590 + $9,800" },
    },
    consolidation: null,
    signed: { date: day(-10), effective: day(25), reference: "Quartzline order QZ-RN-5", renewal: true, termMonths: 12 },
    firstQuote: { lines: [{ name: "Cores", p: 665 }], fee: 12600, text: "250 × $665 + $12,600" },
    costs: [],
    credits: [
      { kind: "free months", label: "Two free months", amount: 24250 },
      { kind: "service credit", label: "Outage credit", amount: 5000 },
    ],
    prepayOffer: null,
  },
  {
    id: "OP-11",
    contractId: "saffron-contact-center",
    title: "Saffron Contact Center renewal: an increase held below the first quote",
    markedStage: "contracted",
    owner: "Ingrid Solheim",
    evidence: [{ date: day(-12), source: "Fennick order form FN-RN-8", text: "Renewed at $515 an agent." }],
    ownerAgreed: day(-20),
    cases: {
      low: { lines: [{ name: "Agents", q: 110, p: 515 }], label: "110 × $515" },
      base: { lines: [{ name: "Agents", q: 110, p: 515 }], label: "110 × $515" },
      high: { lines: [{ name: "Agents", q: 110, p: 515 }], label: "110 × $515" },
    },
    consolidation: null,
    signed: { date: day(-12), effective: day(61), reference: "Fennick order form FN-RN-8", renewal: true, termMonths: 12 },
    firstQuote: { lines: [{ name: "Agents", p: 545 }], text: "110 × $545" },
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-12",
    contractId: "emberwick-video-hosting",
    title: "Emberwick Video Hosting renewal at a lower flat fee",
    markedStage: "contracted",
    owner: "Elena Brandt",
    evidence: [{ date: { month: -1, d: 15 }, source: "Emberwick order form EW-RN-2", text: "Renewed at a flat $118,000 a year." }],
    ownerAgreed: { month: -1, d: 8 },
    cases: {
      low: { fee: 118000, label: "flat $118,000" },
      base: { fee: 118000, label: "flat $118,000" },
      high: { fee: 118000, label: "flat $118,000" },
    },
    consolidation: null,
    signed: { date: { month: -1, d: 15 }, effective: { month: 0, d: 1 }, reference: "Emberwick order form EW-RN-2", renewal: true, termMonths: 12 },
    firstQuote: { lines: [], fee: 147056, text: "flat $147,056" },
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-13",
    contractId: "bellwether-statistical-desktop-research",
    title: "Move Bellwether (Research) into the main agreement",
    markedStage: "validated",
    owner: "Amara Diallo",
    evidence: [{ date: day(-20), source: "Bellwether main agreement, price schedule", text: "The main agreement prices the same desktop at $580 a seat." }],
    ownerAgreed: day(-6),
    cases: {
      low: { eliminate: true, addedUnits: 42, label: "+42 seats at $580" },
      base: { eliminate: true, addedUnits: 40, label: "+40 seats at $580" },
      high: { eliminate: true, addedUnits: 36, label: "+36 seats at $580" },
    },
    consolidation: { into: "bellwether-statistical-desktop", line: "Seats", start: { month: 7, d: 1 } },
    signed: null,
    firstQuote: null,
    costs: [],
    credits: [],
    prepayOffer: null,
  },
  {
    id: "OP-14",
    contractId: "aldertree-knowledge-base",
    title: "Aldertree Knowledge Base: reprice at renewal",
    markedStage: "validated",
    owner: "Priya Raman",
    evidence: [{ date: day(-15), source: "Aldertree renewal plan", text: "Ask for $126.45 a seat in return for a two-year term, agreed with the owner." }],
    ownerAgreed: day(-5),
    cases: {
      low: { lines: [{ name: "Seats", p: 133.48 }], label: "$133.48 a seat" },
      base: { lines: [{ name: "Seats", p: 126.45 }], label: "$126.45 a seat" },
      high: { lines: [{ name: "Seats", p: 119.43 }], label: "$119.43 a seat" },
    },
    consolidation: null,
    signed: null,
    firstQuote: null,
    costs: [],
    credits: [],
    prepayOffer: null,
  },
];

/** Tools that do the same job, and what the plan does about each pair. */
export const OVERLAPS: { keep: string; drop: string; text: string; opportunityId: string }[] = [
  {
    keep: "ostrava-assistant-enterprise",
    drop: "starling-transcription",
    text: "The Ostrava assistant transcribes and summarizes meetings, which is what Starling is used for.",
    opportunityId: "OP-04",
  },
  {
    keep: "glasswing-survey",
    drop: "quillstream-forms",
    text: "Glasswing's survey builder handles the forms Quillstream Forms holds today.",
    opportunityId: "OP-05",
  },
  {
    keep: "bellwether-statistical-desktop",
    drop: "bellwether-statistical-desktop-research",
    text: "Two agreements for the same desktop: Research pays $905 a seat, the main agreement $580.",
    opportunityId: "OP-13",
  },
];

export function opportunity(id: string): Opportunity {
  const found = OPPORTUNITIES.find((o) => o.id === id);
  if (!found) throw new Error(`unknown opportunity ${id}`);
  return found;
}
