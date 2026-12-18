/**
 * M17 prepayment. An offer of n years upfront at discount d on an annual price A. The implied
 * return r* solves n(1 - d) - 1 = Σ for k = 1 to n - 1 of (1 + r*)^-k, found by bisection on
 * -50% to 100% with 80 halvings. Prepay only if r* is above the cost of debt.
 */
import { roundMoney as r, roundPercent } from "../lib/contract-math/math.ts";

export interface PrepayResult {
  years: number;
  discount: number;
  annual: number;
  cashAtSigning: number;
  extraCash: number;
  /** The saving a year, which counts as reprice only if the offer is accepted. */
  saving: number;
  /** Implied return in percent, or null when no rate in the band solves it. */
  impliedReturn: number | null;
  costOfDebt: number;
  recommendation: "prepay" | "do not prepay";
}

export function impliedReturn(years: number, discount: number): number | null {
  if (!Number.isInteger(years) || years < 2) return null;
  const target = years * (1 - discount) - 1;
  const gap = (rate: number) => {
    let sum = 0;
    for (let k = 1; k <= years - 1; k++) sum += (1 + rate) ** -k;
    return sum - target;
  };
  let lo = -0.5;
  let hi = 1;
  if (gap(lo) < 0 || gap(hi) > 0) return null;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (gap(mid) > 0) lo = mid;
    else hi = mid;
  }
  return roundPercent(((lo + hi) / 2) * 100);
}

export function prepayTest(annual: number, years: number, discount: number, costOfDebt: number): PrepayResult {
  const cashAtSigning = r(years * annual * (1 - discount));
  const rate = impliedReturn(years, discount);
  return {
    years,
    discount,
    annual,
    cashAtSigning,
    extraCash: r(cashAtSigning - annual),
    saving: r(annual * discount),
    impliedReturn: rate,
    costOfDebt,
    recommendation: rate !== null && rate > costOfDebt ? "prepay" : "do not prepay",
  };
}
