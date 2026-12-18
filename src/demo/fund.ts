/** The invented fund that bought Larkfield Group. Roles only: no named people. */

export interface FundInputs {
  /** The multiple the fund values EBITDA at, for example 12 for 12.0x. */
  multiple: number;
  multipleLow: number;
  multipleHigh: number;
  multipleStep: number;
  /** Last twelve months EBITDA, in dollars. */
  ltmEbitda: number;
  /** Cost of debt, in percent a year. */
  costOfDebt: number;
}

export const FUND = {
  name: "Corrowind Capital Partners",
  vehicle: "Fund III",
  valuedOn: "EBITDA",
} as const;

export const DEMO_FUND_INPUTS: FundInputs = {
  multiple: 12,
  multipleLow: 10,
  multipleHigh: 14,
  multipleStep: 1,
  ltmEbitda: 64_000_000,
  costOfDebt: 9.5,
};

/** Checks fund inputs typed on the Method page. Returns a sentence per problem. */
export function fundInputProblems(inputs: FundInputs): string[] {
  const problems: string[] = [];
  const finite = (v: number) => typeof v === "number" && Number.isFinite(v);
  if (!finite(inputs.multiple) || inputs.multiple <= 0) problems.push("The multiple must be a number above 0.");
  if (!finite(inputs.multipleLow) || !finite(inputs.multipleHigh) || inputs.multipleLow <= 0 || inputs.multipleHigh < inputs.multipleLow) {
    problems.push("The range must run from a low multiple above 0 to a high multiple at or above it.");
  }
  if (!finite(inputs.multipleStep) || inputs.multipleStep <= 0) problems.push("The range step must be above 0.");
  else if (finite(inputs.multipleLow) && finite(inputs.multipleHigh) && (inputs.multipleHigh - inputs.multipleLow) / inputs.multipleStep > 40) {
    problems.push("The range holds more than 40 steps; use a larger step.");
  }
  if (!finite(inputs.ltmEbitda) || inputs.ltmEbitda <= 0) problems.push("LTM EBITDA must be a number above 0.");
  if (!finite(inputs.costOfDebt) || inputs.costOfDebt < 0) problems.push("The cost of debt cannot be negative.");
  return problems;
}
