/**
 * Copied from github.com/connorfray/sam-seat-calculator at commit 3ddb9e0be6cb6b1d21351206681b7feacfa7dd18, src/chart.ts.
 * MIT License, Copyright (c) 2026 Connor Fray. svg and niceStep only, now exported, with function bodies unchanged.
 */

const SVG_NS = "http://www.w3.org/2000/svg";

export function svg<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attrs: Record<string, string | number>,
): SVGElementTagNameMap[K] {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) el.setAttribute(key, String(value));
  return el;
}

/** Round axis steps: 1, 2 or 5 times a power of ten. */
export function niceStep(max: number, targetTicks: number): number {
  if (max <= 0) return 1;
  const rough = max / targetTicks;
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const ratio = rough / power;
  const factor = ratio <= 1 ? 1 : ratio <= 2 ? 2 : ratio <= 5 ? 5 : 10;
  return factor * power;
}
