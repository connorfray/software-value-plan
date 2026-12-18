import { describe, expect, it } from "vitest";
import { csvCell, parseCsv, toCsv, type Cell } from "../src/engine/csv.ts";
import { AP_COLUMNS } from "../src/demo/ap.ts";
import { apCsv, contractsCsv } from "../src/ui/models/spend.ts";
import { registerCsv } from "../src/ui/models/plan.ts";
import { goldenPlan } from "./helpers.ts";

const asText = (rows: Cell[][]) => rows.map((row) => row.map((c) => (c === null ? "" : String(c))));

describe("the CSV writer and reader", () => {
  it("round trip commas, quotes, line breaks, CRLF and a byte order mark", () => {
    const head = ["Name", "Note", "Amount"];
    const rows: Cell[][] = [
      ["Kestrel Backup, via Meridian", 'He said "hold"', 88400],
      ["Two\nlines", "Windows\r\nbreak", -2400.5],
      ["", null, 0],
    ];
    const text = toCsv(head, rows, { bom: true });
    expect(text.startsWith("﻿")).toBe(true);
    expect(text.endsWith("\r\n")).toBe(true);
    expect(parseCsv(text)).toEqual([head, ...asText(rows)]);
    expect(parseCsv(text.replace(/\r\n/g, "\n").replace(/^﻿/, ""))).toEqual([head, ...asText(rows)].map((r) => r.map((c) => c.replace(/\r\n/g, "\n"))));
  });

  it("puts an apostrophe before text that a spreadsheet would run as a formula, never before a number", () => {
    expect(csvCell("=SUM(A1:A2)")).toBe("'=SUM(A1:A2)");
    expect(csvCell("+1 555 0100")).toBe("'+1 555 0100");
    expect(csvCell("-$3,200")).toBe(`"'-$3,200"`);
    expect(csvCell("@vendor")).toBe("'@vendor");
    expect(csvCell("'=already")).toBe("''=already");
    expect(csvCell(-3200)).toBe("-3200");
    expect(csvCell(0)).toBe("0");
    expect(csvCell("plain 'quote'")).toBe("plain 'quote'");
    expect(() => csvCell(Number.NaN)).toThrow();
  });

  it("the reader strips that one apostrophe, so those cells round trip too", () => {
    const rows: Cell[][] = [["=SUM(A1:A2)", "+1", "-$3,200", "@vendor", "'=already", "'kept", -5]];
    expect(parseCsv(toCsv(["a", "b", "c", "d", "e", "f", "g"], rows))[1]).toEqual(["=SUM(A1:A2)", "+1", "-$3,200", "@vendor", "'=already", "'kept", "-5"]);
  });
});

describe("the downloads", () => {
  const plan = goldenPlan();

  for (const [name, csv] of [
    ["AP export", apCsv(plan)],
    ["contracts", contractsCsv(plan)],
    ["plan register", registerCsv(plan)],
  ] as const) {
    it(`the ${name} reads back as written`, () => {
      const back = parseCsv(toCsv(csv.head, csv.rows, { bom: true }));
      expect(back[0]).toEqual(csv.head);
      expect(back.slice(1)).toEqual(asText(csv.rows));
      expect(csv.filename.endsWith(".csv")).toBe(true);
    });
  }

  it("the AP export keeps the column order of the source system", () => {
    expect(apCsv(plan).head).toEqual([...AP_COLUMNS]);
    expect(apCsv(plan).rows).toHaveLength(plan.baseline.ledger.length);
  });
});
