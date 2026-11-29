/**
 * CSV for German spreadsheet programs: semicolons, decimal comma, UTF-8 with
 * BOM and CRLF line ends – opens in Excel and LibreOffice without an import
 * dialog. Cells that start like a formula get a leading apostrophe.
 */
export const CSV_MIME = 'text/csv; charset=utf-8'

/**
 * A CSV cell. Text that starts like a formula gets a leading apostrophe (CSV
 * injection), cells with separators, quotes or line breaks are quoted.
 */
export function csvText(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value
  return /[;"\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe
}

/** Cents as a German decimal without thousands separator: -123456 → "-1234,56". */
export function csvAmount(cents: number): string {
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, '0')}`
}

/** A plain number with decimal comma: 1.5 → "1,5". */
export function csvNumber(value: number): string {
  return Number.isFinite(value) ? String(value).replace('.', ',') : ''
}

/** Rows of already formatted cells (see `csvText`, `csvAmount`) as a CSV file. */
export function createCsv(rows: readonly (readonly string[])[]): Buffer {
  return Buffer.from(`\ufeff${rows.map((row) => row.join(';')).join('\r\n')}\r\n`, 'utf8')
}
