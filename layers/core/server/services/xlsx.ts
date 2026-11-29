import { createZip } from './zip'

/**
 * Minimal XLSX (Office Open XML spreadsheet) writer: text, numbers and a
 * handful of formats, column widths and frozen header rows. Text is always
 * written as an inline string, never as a formula, so content from users
 * cannot become a formula in the spreadsheet.
 */
export type CellStyle =
  'text' | 'bold' | 'money' | 'moneyBold' | 'percent' | 'integer' | 'heading' | 'date' | 'datetime'
export type Cell = string | number | null | { value: string | number; style: CellStyle }

export interface Sheet {
  /** At most 31 characters, none of `[]:*?/\`. */
  name: string
  rows: Cell[][]
  /** Width per column in characters. */
  columnWidths?: number[]
  /** Rows and columns that stay visible while scrolling. */
  freeze?: { rows: number; columns: number }
}

const STYLE_INDEX: Record<CellStyle, number> = {
  text: 0,
  bold: 1,
  money: 2,
  moneyBold: 3,
  percent: 4,
  integer: 5,
  heading: 6,
  date: 7,
  datetime: 8,
}

const NS_MAIN = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const NS_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const NS_PKG_REL = 'http://schemas.openxmlformats.org/package/2006/relationships'
const HEADER = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n'

// Characters XML 1.0 does not allow (control characters except tab and line breaks).
// eslint-disable-next-line no-control-regex
const INVALID_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g

export function escapeXml(value: string): string {
  return value
    .replace(INVALID_XML, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30)

/**
 * Spreadsheet serial number of a wall-clock date and time (`YYYY-MM-DD` or
 * `YYYY-MM-DDTHH:mm`, no zone): days since 1899-12-30, time as fraction.
 */
export function serialDate(local: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(local)
  if (!match) throw new Error(`Invalid date: ${local}`)
  const [year, month, day, hour, minute] = match.slice(1).map((part) => Number(part ?? 0))
  return (Date.UTC(year!, month! - 1, day!, hour!, minute!) - EXCEL_EPOCH) / 86_400_000
}

/** 0 → "A", 25 → "Z", 26 → "AA". */
export function columnName(index: number): string {
  let name = ''
  let rest = index + 1
  while (rest > 0) {
    const remainder = (rest - 1) % 26
    name = String.fromCharCode(65 + remainder) + name
    rest = Math.floor((rest - 1) / 26)
  }
  return name
}

/** Sheet names: at most 31 characters, without `[]:*?/\`. */
export function sheetName(name: string): string {
  return name.replace(/[[\]:*?/\\]/g, ' ').slice(0, 31) || 'Tabelle'
}

function cellXml(cell: Cell, ref: string): string {
  if (cell === null || cell === '') return ''
  const { value, style } =
    typeof cell === 'object' ? cell : { value: cell, style: 'text' as CellStyle }
  const s = STYLE_INDEX[style]
  const styleAttr = s ? ` s="${s}"` : ''
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return ''
    return `<c r="${ref}"${styleAttr}><v>${value}</v></c>`
  }
  return `<c r="${ref}"${styleAttr} t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`
}

function sheetXml(sheet: Sheet): string {
  const views = sheet.freeze
    ? (() => {
        const { rows, columns } = sheet.freeze
        const topLeft = `${columnName(columns)}${rows + 1}`
        const pane = [
          columns ? ` xSplit="${columns}"` : '',
          rows ? ` ySplit="${rows}"` : '',
          ` topLeftCell="${topLeft}" activePane="${rows && columns ? 'bottomRight' : rows ? 'bottomLeft' : 'topRight'}" state="frozen"`,
        ].join('')
        return `<sheetViews><sheetView workbookViewId="0"><pane${pane}/></sheetView></sheetViews>`
      })()
    : ''
  const cols = sheet.columnWidths?.length
    ? `<cols>${sheet.columnWidths
        .map(
          (width, index) =>
            `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`,
        )
        .join('')}</cols>`
    : ''
  const rows = sheet.rows
    .map((row, rowIndex) => {
      const cells = row
        .map((cell, columnIndex) => cellXml(cell, `${columnName(columnIndex)}${rowIndex + 1}`))
        .join('')
      return `<row r="${rowIndex + 1}">${cells}</row>`
    })
    .join('')
  return `${HEADER}<worksheet xmlns="${NS_MAIN}">${views}${cols}<sheetData>${rows}</sheetData></worksheet>`
}

const STYLES = `${HEADER}<styleSheet xmlns="${NS_MAIN}">
<numFmts count="3"><numFmt numFmtId="164" formatCode="#,##0.00\\ &quot;€&quot;"/><numFmt numFmtId="165" formatCode="dd.mm.yyyy"/><numFmt numFmtId="166" formatCode="dd.mm.yyyy hh:mm"/></numFmts>
<fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="14"/><name val="Calibri"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="9">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="164" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="164" fontId="1" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1"/>
<xf numFmtId="10" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="3" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="165" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
<xf numFmtId="166" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export function createXlsx(sheets: Sheet[]): Buffer {
  if (!sheets.length) throw new Error('A workbook needs at least one sheet')
  const names = sheets.map((sheet) => sheetName(sheet.name))
  const contentTypes = `${HEADER}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${sheets
  .map(
    (_, index) =>
      `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`,
  )
  .join('\n')}
</Types>`
  const rootRels = `${HEADER}<Relationships xmlns="${NS_PKG_REL}"><Relationship Id="rId1" Type="${NS_REL}/officeDocument" Target="xl/workbook.xml"/></Relationships>`
  const workbook = `${HEADER}<workbook xmlns="${NS_MAIN}" xmlns:r="${NS_REL}"><sheets>${names
    .map(
      (name, index) =>
        `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`,
    )
    .join('')}</sheets></workbook>`
  const workbookRels = `${HEADER}<Relationships xmlns="${NS_PKG_REL}">${sheets
    .map(
      (_, index) =>
        `<Relationship Id="rId${index + 1}" Type="${NS_REL}/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`,
    )
    .join(
      '',
    )}<Relationship Id="rId${sheets.length + 1}" Type="${NS_REL}/styles" Target="styles.xml"/></Relationships>`

  return createZip([
    { name: '[Content_Types].xml', data: contentTypes },
    { name: '_rels/.rels', data: rootRels },
    { name: 'xl/workbook.xml', data: workbook },
    { name: 'xl/_rels/workbook.xml.rels', data: workbookRels },
    { name: 'xl/styles.xml', data: STYLES },
    ...sheets.map((sheet, index) => ({
      name: `xl/worksheets/sheet${index + 1}.xml`,
      data: sheetXml(sheet),
    })),
  ])
}
