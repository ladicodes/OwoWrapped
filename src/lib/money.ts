/**
 * Money helpers. Every monetary value inside OwoWrapped is an integer number of
 * minor units (kobo for NGN). Floats are only produced at the display edge.
 */

export interface ParsedAmount {
  /** Absolute value in minor units. */
  minor: number
  negative: boolean
  /** Explicit CR / DR marker found next to the number. */
  marker: 'cr' | 'dr' | null
}

const CURRENCY_NOISE = /(₦|NGN|N(?=\s*\d)|USD|\$|GBP|£|EUR|€)/gi

/**
 * Parse a statement amount into integer minor units without going through
 * floating point multiplication. Accepts "₦1,234.56", "(1,234.56)", "-1234.5",
 * "1,234.56 CR", "1234.565" (rounded half-up on the third decimal).
 * Returns null when the cell is not a number. Empty / "-" cells return null.
 */
export function parseAmount(input: unknown): ParsedAmount | null {
  if (input === null || input === undefined) return null
  if (typeof input === 'number') {
    if (!Number.isFinite(input)) return null
    return parseAmount(input.toFixed(6))
  }
  let s = String(input).trim()
  if (!s || s === '-' || s === '--' || s.toLowerCase() === 'nil') return null

  let marker: ParsedAmount['marker'] = null
  // CR / DR marker after the number ("1,000.00 CR", "1,000.00CR") or before it ("DR 500").
  const suffix = s.match(/(?<=[\d\s).])(CR|DR)\.?$/i)
  const prefix = s.match(/^(CR|DR)\.?\s+(?=[\d(₦N-])/i)
  if (suffix) {
    marker = suffix[1].toLowerCase() as 'cr' | 'dr'
    s = s.slice(0, suffix.index).trim()
  } else if (prefix) {
    marker = prefix[1].toLowerCase() as 'cr' | 'dr'
    s = s.slice(prefix[0].length).trim()
  }
  let negative = false
  if (/^\(.*\)$/.test(s)) {
    negative = true
    s = s.slice(1, -1)
  }
  s = s.replace(CURRENCY_NOISE, '').replace(/[\s,]/g, '')
  if (s.startsWith('+')) s = s.slice(1)
  if (s.startsWith('-')) {
    negative = !negative
    s = s.slice(1)
  }
  if (s.endsWith('-')) {
    negative = !negative
    s = s.slice(0, -1)
  }
  if (!/^\d+(\.\d*)?$|^\.\d+$/.test(s)) return null

  const [intPart = '0', fracPartRaw = ''] = s.split('.')
  const frac = (fracPartRaw + '000').slice(0, 3)
  let minor = Number(intPart || '0') * 100 + Number(frac.slice(0, 2))
  if (Number(frac[2]) >= 5) minor += 1
  if (!Number.isSafeInteger(minor)) return null
  return { minor, negative: negative && minor !== 0, marker }
}

export function formatNaira(minor: number, opts: { kobo?: boolean; currency?: string } = {}): string {
  const currency = opts.currency ?? 'NGN'
  const symbol = currency === 'NGN' ? '₦' : currency + ' '
  const negative = minor < 0
  const abs = Math.abs(minor)
  const whole = Math.floor(abs / 100)
  const kobo = abs % 100
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  const body = opts.kobo ? `${wholeStr}.${kobo.toString().padStart(2, '0')}` : wholeStr
  return `${negative ? '-' : ''}${symbol}${body}`
}

/** Compact display, e.g. ₦4.2M, ₦850K. Display-only rounding. */
export function formatCompact(minor: number, currency = 'NGN'): string {
  const symbol = currency === 'NGN' ? '₦' : currency + ' '
  const negative = minor < 0
  const naira = Math.abs(minor) / 100
  // Pick the unit from the *rounded* value so 999,950 shows as 1M, not 1000K.
  const units: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']]
  let out = Math.round(naira).toLocaleString('en-NG')
  for (let u = units.length - 1; u >= 0; u--) {
    const [size, label] = units[u]
    if (size === 1e3 && naira < 10_000) break
    if (naira < size) break
    let v = trim(naira / size)
    let l = label
    if (Number(v) >= 1000 && u > 0) {
      v = trim(naira / units[u - 1][0])
      l = units[u - 1][1]
    }
    out = v + l
  }
  return `${negative ? '-' : ''}${symbol}${out}`
}

function trim(n: number): string {
  return n >= 100 ? Math.round(n).toString() : n.toFixed(1).replace(/\.0$/, '')
}

export function sumMinor(values: number[]): number {
  let total = 0
  for (const v of values) total += v
  return total
}

export function formatCount(n: number): string {
  return n.toLocaleString('en-NG')
}
