/** Date parsing for the many ways Nigerian statements print dates. Output is always YYYY-MM-DD. */

const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
  january: 1, february: 2, march: 3, april: 4, june: 6, july: 7, august: 8, september: 9, october: 10,
  november: 11, december: 12,
}

export type DateOrder = 'dmy' | 'mdy'

export function isValidYmd(y: number, m: number, d: number): boolean {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1) return false
  return d <= daysInMonth(y, m)
}

export function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate()
}

export function ymd(y: number, m: number, d: number): string {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function fullYear(y: number): number {
  return y < 100 ? 2000 + y : y
}

/** Excel serial date (1900 system) → ISO. */
export function excelSerialToIso(serial: number): string | null {
  if (!Number.isFinite(serial) || serial < 30000 || serial > 80000) return null
  const ms = Math.round((serial - 25569) * 86400 * 1000)
  const d = new Date(ms)
  return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
}

/**
 * Parse one date cell. `order` resolves ambiguous numeric dates; Nigerian
 * statements are day-first, so 'dmy' is the default.
 */
export function parseDate(value: unknown, order: DateOrder = 'dmy'): string | null {
  if (value === null || value === undefined) return null
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null
    return ymd(value.getUTCFullYear(), value.getUTCMonth() + 1, value.getUTCDate())
  }
  if (typeof value === 'number') return excelSerialToIso(value)
  const s = String(value).trim().replace(/\s+/g, ' ')
  if (!s) return null
  if (/^\d{5}(\.\d+)?$/.test(s)) return excelSerialToIso(Number(s))

  // ISO: 2026-01-31, 2026/01/31, optionally with time.
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:$|[T\s])/)
  if (m) {
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
    return isValidYmd(y, mo, d) ? ymd(y, mo, d) : null
  }
  // Numeric day-first or month-first: 31/01/2026, 01-31-26, 31.01.2026
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})(?:$|[\s,T])/)
  if (m) {
    const a = Number(m[1])
    const b = Number(m[2])
    const y = fullYear(Number(m[3]))
    const [d, mo] = order === 'dmy' ? [a, b] : [b, a]
    return isValidYmd(y, mo, d) ? ymd(y, mo, d) : null
  }
  // 31-Jan-2026, 31 Jan 2026, 31st January, 2026, 31-JAN-26
  m = s.match(/^(?:[A-Za-z]{3,9},?\s)?(\d{1,2})(?:st|nd|rd|th)?[-\s/.]([A-Za-z]{3,9})\.?[-\s/.,]+(\d{2,4})(?:$|[\s,T])/)
  if (m) {
    const mo = MONTHS[m[2].toLowerCase()]
    const d = Number(m[1])
    const y = fullYear(Number(m[3]))
    return mo && isValidYmd(y, mo, d) ? ymd(y, mo, d) : null
  }
  // Jan 31, 2026 / January 31 2026 / Sat, Jan 31 2026
  m = s.match(/^(?:[A-Za-z]{3,9},?\s)?([A-Za-z]{3,9})\.?\s(\d{1,2})(?:st|nd|rd|th)?,?\s(\d{4})(?:$|[\s,T])/)
  if (m) {
    const mo = MONTHS[m[1].toLowerCase()]
    const d = Number(m[2])
    const y = Number(m[3])
    return mo && isValidYmd(y, mo, d) ? ymd(y, mo, d) : null
  }
  return null
}

/** Decide whether a column of numeric dates is day-first or month-first. */
export function inferDateOrder(values: unknown[]): DateOrder {
  let dmyEvidence = 0
  let mdyEvidence = 0
  for (const v of values) {
    if (typeof v !== 'string') continue
    const m = v.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
    if (!m) continue
    if (Number(m[1]) > 12) dmyEvidence++
    if (Number(m[2]) > 12) mdyEvidence++
  }
  return mdyEvidence > dmyEvidence ? 'mdy' : 'dmy'
}

export function dayDiff(a: string, b: string): number {
  return Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86400000)
}

export function addDays(iso: string, n: number): string {
  const d = new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000)
  return ymd(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate())
}

export function weekday(iso: string): number {
  return new Date(iso + 'T00:00:00Z').getUTCDay()
}

export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
export const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

export function monthLabel(month: string, short = false): string {
  const [y, m] = month.split('-').map(Number)
  const name = MONTH_NAMES[m - 1]
  return short ? name.slice(0, 3) : `${name} ${y}`
}

export function prettyDate(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTH_NAMES[m - 1].slice(0, 3)} ${y}`
}

/** Look for "01 Jan 2026 to 31 Dec 2026"-style statement period text. */
export function findDeclaredPeriod(text: string): { start: string; end: string } | null {
  const datePat = String.raw`(\d{1,2}[-/. ](?:\d{1,2}|[A-Za-z]{3,9})[-/., ]+\d{2,4}|\d{4}-\d{2}-\d{2})`
  const re = new RegExp(datePat + String.raw`\s*(?:to|-|–|through|till)\s*` + datePat, 'i')
  const m = text.match(re)
  if (!m) return null
  const start = parseDate(m[1])
  const end = parseDate(m[2])
  if (!start || !end || start > end) return null
  return { start, end }
}
