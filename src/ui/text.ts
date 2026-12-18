/**
 * Display rules (M20). Tiles and the brief use shortMoney; tables use the copied money(), which
 * shows cents only when a value has them. Ranges are written with "to".
 */
import { money } from "../lib/ui/format.ts";
import { dateLabel, monthLabel } from "../engine/dates.ts";

export { money, dateLabel };

/** "Nov 2026". */
export const monthText = monthLabel;

const TWO = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const ONE = new Intl.NumberFormat("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const WHOLE = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

function roundTo(value: number, decimals: number): number {
  const f = 10 ** decimals;
  return (Math.sign(value) * Math.round((Math.abs(value) + 1e-9) * f)) / f;
}

/** $1M and up: two decimals and M ($3.79M). $1K and up: one decimal, always shown, and K ($63.0K). Below that: money(). */
export function shortMoney(value: number): string {
  const sign = value < 0 ? "-" : "";
  const abs = Math.abs(value);
  const millions = roundTo(abs / 1e6, 2);
  if (millions >= 1) return `${sign}$${TWO.format(millions)}M`;
  const thousands = roundTo(abs / 1e3, 1);
  if (thousands >= 1000) return `${sign}$${TWO.format(roundTo(abs / 1e6, 2))}M`;
  if (thousands >= 1) return `${sign}$${ONE.format(thousands)}K`;
  return money(value);
}

const CENTS = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Always two decimals: "$0.00", for check rows. */
export function cents(value: number): string {
  return CENTS.format(value === 0 ? 0 : value);
}

/** A money change with its sign: "+$330.5K" or "-$29.2K". */
export function signedShort(value: number): string {
  return value > 0 ? `+${shortMoney(value)}` : shortMoney(value);
}

/** A money change with its sign, in table form: "+$330,480" or "-$3,200". */
export function signedMoney(value: number): string {
  return value > 0 ? `+${money(value)}` : money(value);
}

/** 12 becomes "12.0x". */
export function multipleLabel(value: number): string {
  return `${ONE.format(roundTo(value, 1))}x`;
}

/** A fraction as a percent with fixed decimals: 0.08396 becomes "8.4%". */
export function percent(fraction: number, decimals: number): string {
  return `${roundTo(fraction * 100, decimals).toFixed(decimals)}%`;
}

/** A percent value already in percent units, with its sign: 5.69 becomes "+5.69%". */
export function signedPercent(value: number, decimals = 2): string {
  const text = `${Math.abs(roundTo(value, decimals)).toFixed(decimals)}%`;
  return value > 0 ? `+${text}` : value < 0 ? `-${text}` : text;
}

export function count(n: number): string {
  return WHOLE.format(n);
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${count(n)} ${n === 1 ? one : many}`;
}

/** "in 8 days", "due today" or "8 days ago". */
export function daysFrom(n: number): string {
  if (n === 0) return "due today";
  return n > 0 ? `in ${plural(n, "day")}` : `${plural(-n, "day")} ago`;
}

/** "Day 77 of 100". */
export function planDayLabel(day: number): string {
  return `Day ${day} of 100`;
}

/** A range written with "to", never with a dash. */
export function range(low: string, high: string): string {
  return `${low} to ${high}`;
}

/** The first word of a contract title, used as a short name: "Marrowstone Warehouse" becomes "Marrowstone". */
export function shortName(title: string): string {
  return title.split(" ")[0] ?? title;
}

/** Capitalizes the first letter. */
export function upperFirst(text: string): string {
  return text.length === 0 ? text : (text[0] as string).toUpperCase() + text.slice(1);
}

/** Joins a list with commas and "and". */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join("");
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}
