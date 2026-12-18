/**
 * M4 scope and attribution. Only ledger codes 6100 and 6150 are in scope; other lines are listed
 * by account and never counted. In-scope lines are matched in a fixed order: a contract's PO,
 * then the supplier (or card merchant) name, then "Unmapped: <raw name>", which is still counted.
 */
import type { Contract } from "../demo/contracts.ts";
import type { Vendor } from "../demo/company.ts";

export const IN_SCOPE_CODES = ["6100", "6150"];

const SUFFIXES = new Set(["LLC", "INC", "LTD", "LIMITED", "CORP", "CORPORATION", "CO", "PLC", "GMBH", "LP", "LLP", "HOLDINGS"]);

/**
 * Uppercase; & becomes AND; any character outside A to Z and 0 to 9 becomes a space; spaces
 * collapse; trailing company suffixes are stripped, repeatedly.
 */
export function normalizeName(raw: string): string {
  const words = raw
    .toUpperCase()
    .replace(/&/g, " AND ")
    .replace(/[^A-Z0-9]/g, " ")
    .split(" ")
    .filter(Boolean);
  while (words.length > 1 && SUFFIXES.has(words[words.length - 1] as string)) words.pop();
  return words.join(" ");
}

export interface AttributionLine {
  ledgerAccount: string;
  supplier: string;
  merchant: string;
  purchaseOrder: string;
  journalMemo: string;
  lineMemo: string;
}

export type Attribution =
  | { scope: "out"; account: string }
  | {
      scope: "in";
      account: string;
      rule: "po" | "name" | "unmapped";
      /** The publisher. Null when unmapped. */
      vendor: string | null;
      contractId: string | null;
      /** "via <reseller>" when the PO is for a contract bought through a reseller. */
      via: string | null;
      /** "Unmapped: <raw name>" when nothing matched. */
      unmappedName: string | null;
    };

export function ledgerCode(account: string): string {
  return account.split(":")[0]?.trim() ?? "";
}

export interface Matcher {
  attribute(line: AttributionLine): Attribution;
}

/** Builds the lookup tables once for a set of contracts and vendors. */
export function makeMatcher(contracts: Contract[], vendors: Vendor[]): Matcher {
  const byPo = new Map<string, Contract>();
  for (const c of contracts) if (c.po) byPo.set(c.po, c);
  const byName = new Map<string, Vendor>();
  for (const v of vendors) {
    byName.set(normalizeName(v.name), v);
    for (const alias of v.aliases) byName.set(normalizeName(alias), v);
  }
  const contractsOf = new Map<string, Contract[]>();
  for (const c of contracts) contractsOf.set(c.vendor, [...(contractsOf.get(c.vendor) ?? []), c]);

  return {
    attribute(line: AttributionLine): Attribution {
      const account = line.ledgerAccount;
      if (!IN_SCOPE_CODES.includes(ledgerCode(account))) return { scope: "out", account };

      const viaPo = line.purchaseOrder ? byPo.get(line.purchaseOrder.trim()) : undefined;
      if (viaPo) {
        return {
          scope: "in",
          account,
          rule: "po",
          vendor: viaPo.vendor,
          contractId: viaPo.id,
          via: viaPo.reseller ? `via ${viaPo.reseller}` : null,
          unmappedName: null,
        };
      }

      const raw = line.supplier.trim() || line.merchant.trim();
      const v = byName.get(normalizeName(raw));
      if (v) {
        const own = contractsOf.get(v.name) ?? [];
        const memo = `${line.journalMemo} ${line.lineMemo}`.toLowerCase();
        const byTitle = own.filter((c) => memo.includes(c.title.toLowerCase()));
        const byProduct = own.filter((c) => memo.includes(c.product.toLowerCase()));
        const named = byTitle.length === 1 ? byTitle[0] : byProduct.length === 1 ? byProduct[0] : undefined;
        const found = named ?? (own.length === 1 ? own[0] : undefined);
        return { scope: "in", account, rule: "name", vendor: v.name, contractId: found?.id ?? null, via: null, unmappedName: null };
      }

      return { scope: "in", account, rule: "unmapped", vendor: null, contractId: null, via: null, unmappedName: `Unmapped: ${raw || "(no name)"}` };
    },
  };
}
