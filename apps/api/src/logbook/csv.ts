// Spreadsheet programs run a cell that starts with one of these as a formula.
const FORMULA_START = /^[=+\-@\t\r]/;
const NEEDS_QUOTES = /[",\r\n]/;

/**
 * One CSV field. Text that a spreadsheet would take for a formula gets a
 * leading apostrophe, which makes it plain text there.
 */
export function csvCell(value: string | number) {
  if (typeof value === 'number') return String(value);
  const text = FORMULA_START.test(value) ? `'${value}` : value;
  return NEEDS_QUOTES.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** Rows joined with CRLF, the line ending RFC 4180 asks for. */
export function toCsv(rows: (string | number)[][]) {
  return rows.map((row) => row.map(csvCell).join(',') + '\r\n').join('');
}
