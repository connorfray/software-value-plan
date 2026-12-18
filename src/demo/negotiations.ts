/**
 * Negotiation inputs for the vendors the plan negotiates first. The opening ask and the give and
 * get are the negotiator's judgment; every other figure on a negotiation page is computed.
 */

export interface SwitchOption {
  /** What the alternative is, in plain words. */
  text: string;
  /** Its price a year. */
  annual: number;
  /** One-time costs to move, double-running included. */
  oneTime: number;
  oneTimeText: string;
}

export interface NegotiationInput {
  /** The vendor, as named in company.ts. */
  vendor: string;
  /** A short name used in the address, for example "tessaly". */
  slug: string;
  opportunityId: string;
  contacts: string[];
  /** The opening ask a year, and how it reads. */
  openingAsk: number;
  openingText: string;
  switchOption: SwitchOption;
  give: string[];
  get: string[];
  /** Terms to fix while leverage lasts. */
  termsToFix: string[];
  /** Quoted term options a year, by length in years. */
  termOptions: { years: number; annual: number }[];
  /** A reduced quote on file, for the stay test. */
  reducedQuote: { quantity: number; amount: number } | null;
  /** A discount off list the vendor claims for its first quote. */
  claimedDiscount: { percent: number; line: string } | null;
  /** Timeline steps already done. */
  stepsDone: string[];
}

const TERMS_TO_FIX = ["Consent on a sale", "Renewal cap", "Flex-down", "Data export at exit"];

export const NEGOTIATIONS: NegotiationInput[] = [
  {
    vendor: "Tessaly",
    slug: "tessaly",
    opportunityId: "OP-01",
    contacts: ["Hannah Lindqvist", "Rafael Dominguez"],
    openingAsk: 140800,
    openingText: "640 × $220 = $140,800",
    switchOption: {
      text: "Another CRM at $150,000 a year",
      annual: 150000,
      oneTime: 197000,
      oneTimeText: "$140,000 to move, plus 3 months of double-running, $57,000",
    },
    give: ["A 2-year term", "Co-term Service Hub and Insights", "A reference"],
    get: ["$228 a seat", "10% flex-down", "Renewal cap of 3%", "Consent to assign on a sale"],
    termsToFix: TERMS_TO_FIX,
    termOptions: [],
    reducedQuote: { quantity: 680, amount: 178160 },
    claimedDiscount: { percent: 30, line: "Users" },
    stepsDone: [],
  },
  {
    vendor: "Brightwater Software",
    slug: "brightwater",
    opportunityId: "OP-02",
    contacts: ["Sofia Marchetti"],
    openingAsk: 360000,
    openingText: "580 × $450 + $99,000 = $360,000",
    switchOption: {
      text: "Another ERP at $330,000 a year",
      annual: 330000,
      oneTime: 1612000,
      oneTimeText: "$1,200,000 to move, plus $412,000 of double-running",
    },
    give: ["Co-term Payroll", "A 3-year term ending before exit", "A reference", "Signature 30 days before the notice date"],
    get: ["Platform fee of $100,000", "Renewal cap of 3%", "A written change-of-control waiver", "5% flex-down each anniversary"],
    termsToFix: TERMS_TO_FIX,
    termOptions: [
      { years: 3, annual: 389100 },
      { years: 5, annual: 357972 },
    ],
    reducedQuote: null,
    claimedDiscount: null,
    stepsDone: [],
  },
  {
    vendor: "Ostrava AI",
    slug: "ostrava",
    opportunityId: "OP-03",
    contacts: ["Yuki Tanabe"],
    openingAsk: 373920,
    openingText: "1,250 × $264 + 61 × $720 = $373,920",
    switchOption: {
      text: "Another assistant, 1,330 seats at $264, $351,120 a year",
      annual: 351120,
      oneTime: 193440,
      oneTimeText: "$120,000 to move, plus 2 months of double-running, $73,440",
    },
    give: ["A 2-year term", "A case study", "Transcription moves to Ostrava"],
    get: ["Standard at $276", "Premium down to 80 seats", "True-up waived", "Year-2 price hold", "Spending cap of $450,000"],
    termsToFix: TERMS_TO_FIX,
    termOptions: [],
    reducedQuote: null,
    claimedDiscount: null,
    stepsDone: [],
  },
];

export function negotiationInput(slug: string): NegotiationInput | undefined {
  return NEGOTIATIONS.find((n) => n.slug === slug);
}
