/**
 * M16 value. Only savings shown as contracted or realized carry the fund's multiple, taken from a
 * lever run that holds only signed items. The pipeline is shown but never multiplied, and Step 0,
 * one-time items, negotiation performance and cost avoidance never enter the base.
 */
import { roundMoney as r } from "../lib/contract-math/math.ts";
import type { FundInputs } from "../demo/fund.ts";

export interface ValueResult {
  evBase: number;
  multiple: number;
  ev: number;
  sensitivity: { multiple: number; ev: number }[];
}

export function valueOf(evBase: number, fund: FundInputs): ValueResult {
  const steps = Math.max(0, Math.round((fund.multipleHigh - fund.multipleLow) / fund.multipleStep));
  const sensitivity: { multiple: number; ev: number }[] = [];
  for (let i = 0; i <= steps; i++) {
    const multiple = Math.round((fund.multipleLow + i * fund.multipleStep) * 1000) / 1000;
    sensitivity.push({ multiple, ev: r(multiple * evBase) });
  }
  return { evBase, multiple: fund.multiple, ev: r(fund.multiple * evBase), sensitivity };
}
