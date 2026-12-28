/** Reads comma, semicolon or tab separated text, with quotes, as spreadsheets save it. Blank lines are skipped. */
export function readCsv(text: string): string[][] {
  text = text.replace(/^\ufeff/, "");
  const head = text.split(/\r?\n/, 1)[0]!, sep = ["\t", ";", ","].reduce((a, b) => (head.split(b).length > head.split(a).length ? b : a), ",");
  const rows: string[][] = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!, row = rows.at(-1)!;
    if (quoted) { if (c !== '"') row[row.length - 1] += c; else if (text[i + 1] === '"') { row[row.length - 1] += c; i++; } else quoted = false; }
    else if (c === '"' && !row.at(-1)!.trim()) { row[row.length - 1] = ""; quoted = true; }
    else if (c === sep) row.push("");
    else if (c === "\n") rows.push([""]);
    else if (c !== "\r") row[row.length - 1] += c;
  }
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r.some(Boolean));
}
// A leading = + - or @ would run as a formula in a spreadsheet, so it gets a quote mark in front.
const cell = (v: string | number) => (typeof v === "number" ? String(v) : `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`);
export const writeCsv = (rows: (string | number)[][]) => "\ufeff" + rows.map((r) => r.map(cell).join(",")).join("\r\n");
