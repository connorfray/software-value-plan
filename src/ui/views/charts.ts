/**
 * The bridge and the waterfall, drawn in SVG with the copied svg() helper. Every bar carries its
 * own label and signed value, so nothing depends on color alone.
 */
import { niceStep, svg } from "../../lib/ui/svg.ts";
import type { BridgeBar } from "../models/brief.ts";
import { shortMoney } from "../text.ts";

function wrap(text: string, maxChars: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length > maxChars && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function textEl(x: number, y: number, content: string, cls: string, anchor = "middle"): SVGTextElement {
  const t = svg("text", { x, y, class: cls, "text-anchor": anchor });
  t.textContent = content;
  return t;
}

export function waterfallChart(bars: BridgeBar[], label: string, options: { width?: number; height?: number; labelChars?: number } = {}): SVGSVGElement {
  const width = options.width ?? 720;
  const height = options.height ?? 250;
  const top = 26;
  const bottom = 50;
  const left = 4;
  const right = 4;
  const plotH = height - top - bottom;
  const levels = bars.flatMap((b) => (b.kind === "total" ? [b.to] : [b.from, b.to]));
  const min = Math.min(...levels);
  const max = Math.max(...levels);
  const spread = Math.max(1, max - min);
  const step = niceStep(spread * 1.6, 4);
  const floor = Math.max(0, Math.floor((min - spread * 0.3) / step) * step);
  const ceiling = Math.ceil((max + spread * 0.05) / step) * step;
  const y = (v: number) => top + ((ceiling - v) / (ceiling - floor)) * plotH;

  const root = svg("svg", { viewBox: `0 0 ${width} ${height}`, class: "chart waterfall", role: "img", "aria-label": label });
  const title = svg("title", {});
  title.textContent = label;
  root.append(title);

  const slot = (width - left - right) / bars.length;
  const barW = Math.min(64, slot * 0.62);
  root.append(svg("line", { x1: left, x2: width - right, y1: y(floor), y2: y(floor), class: "axis" }));
  bars.forEach((bar, i) => {
    const cx = left + slot * i + slot / 2;
    const x = cx - barW / 2;
    const fromV = bar.kind === "total" ? floor : bar.from;
    const toV = bar.to;
    const y1 = y(Math.max(fromV, toV));
    const y2 = y(Math.min(fromV, toV));
    const cls = bar.kind === "total" ? "bar bar-total" : bar.amount < 0 ? "bar bar-down" : "bar bar-up";
    root.append(svg("rect", { x, y: y1, width: barW, height: Math.max(1, y2 - y1), class: cls }));
    root.append(textEl(cx, y1 - 6, bar.short, "bar-value"));
    const lines = wrap(bar.label, options.labelChars ?? Math.max(8, Math.floor(slot / 7)));
    lines.slice(0, 3).forEach((line, k) => root.append(textEl(cx, y(floor) + 15 + k * 13, line, "bar-label")));
    const next = bars[i + 1];
    if (next) {
      const level = bar.to;
      const nx = left + slot * (i + 1) + slot / 2 - barW / 2;
      root.append(svg("line", { x1: x + barW, x2: nx, y1: y(level), y2: y(level), class: "connector" }));
    }
  });
  root.append(textEl(width - right - 2, 12, `Axis starts at ${shortMoney(floor)}, not zero, so the steps show.`, "axis-note", "end"));
  return root;
}
