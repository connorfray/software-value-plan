/**
 * A CSV writer and a small reader. A text cell that starts with =, +, - or @ gets a leading
 * apostrophe, so a spreadsheet never runs it as a formula; numbers never do. The reader strips
 * that one apostrophe, so those cells round trip too.
 */

export type Cell = string | number | null;

/** Text that a spreadsheet could read as a formula, behind any apostrophes already there. */
const FORMULA_START = /^'*[=+\-@]/;

export function csvCell(value: Cell): string {
  if (value === null) return "";
  let text: string;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("a CSV number must be finite");
    text = String(value);
  } else {
    text = FORMULA_START.test(value) ? `'${value}` : value;
  }
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Rows joined with CRLF, ending in one. Starts with a byte order mark when asked, so a spreadsheet reads UTF-8. */
export function toCsv(head: string[], rows: Cell[][], options: { bom?: boolean } = {}): string {
  const body = [head, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return options.bom ? `\uFEFF${body}` : body;
}

/** Reads CSV text into rows of strings. Handles quotes, doubled quotes, line breaks inside quotes, CRLF, LF and a byte order mark. */
export function parseCsv(text: string): string[][] {
  const source = text.startsWith("\uFEFF") ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  let wasQuoted = false;
  const endCell = () => {
    row.push(cell.startsWith("'") && FORMULA_START.test(cell) ? cell.slice(1) : cell);
    cell = "";
    wasQuoted = false;
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i] as string;
    if (quoted) {
      if (ch === '"') {
        if (source[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          quoted = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell === "") {
      quoted = true;
      wasQuoted = true;
    } else if (ch === ",") {
      endCell();
    } else if (ch === "\r" || ch === "\n") {
      endCell();
      rows.push(row);
      row = [];
      if (ch === "\r" && source[i + 1] === "\n") i++;
    } else {
      cell += ch;
    }
  }
  if (cell !== "" || wasQuoted || row.length > 0) {
    endCell();
    rows.push(row);
  }
  return rows;
}
