/**
 * Copied from github.com/connorfray/sam-seat-calculator at commit 3ddb9e0be6cb6b1d21351206681b7feacfa7dd18, src/format.ts.
 * MIT License, Copyright (c) 2026 Connor Fray. money only, with its function body unchanged.
 */

const whole = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 0,
});
const cents = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** Whole amounts show no cents. Anything else shows two decimals. */
export function money(value: number): string {
  return Number.isInteger(value) ? whole.format(value) : cents.format(value);
}
