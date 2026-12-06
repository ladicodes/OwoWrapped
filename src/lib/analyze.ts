import { baseStatus, findTransferMatches, normaliseDescription, prepare } from './adjust'
import { subscriptionName } from './categorize'
import { addDays, daysInMonth, dayDiff, weekday } from './dates'
import type { Category, Statement, Transaction, TransferMatch, TxnStatus } from './types'

export const SMALL_THRESHOLD_MINOR = 5_000_00 // ₦5,000

export interface TxnLite {
  amountMinor: number
  date: string
  category: Category
  description: string
}

export interface MonthRow {
  month: string
  inMinor: number
  outMinor: number
  count: number
  partial: boolean
  daysCovered: number
}

export interface Stats {
  currency: string
  otherCurrencies: { currency: string; count: number }[]
  coverage: { start: string; end: string; days: number } | null
  raw: { inMinor: number; outMinor: number; count: number }
  adj: { inMinor: number; outMinor: number; netMinor: number; count: number; inCount: number; outCount: number }
  excluded: Record<Exclude<TxnStatus, 'counted'>, number>
  biggestIn: TxnLite | null
  biggestOut: TxnLite | null
  monthly: MonthRow[]
  busiestMonth: { month: string; count: number } | null
  busiestDay: { date: string; count: number } | null
  weekdayCounts: number[]
  busiestWeekday: number
  avgMinor: number
  avgOutMinor: number
  medianOutMinor: number
  categories: { category: Category; outMinor: number; count: number; share: number }[]
  airtime: { count: number; minor: number }
  subscriptions: { name: string; count: number; minor: number; months: number }[]
  charges: { count: number; minor: number }
  small: { count: number; minor: number; threshold: number }
  counterparties: { name: string; count: number; inCount: number; outCount: number }[]
  distinctRecipients: number
  transferOutCount: number
  savings: { outCount: number; outMinor: number; inCount: number; inMinor: number }
  activeDays: number
  longestStreak: { days: number; start: string; end: string } | null
  topFiveOutShare: number
  weekendOutShare: number
  fullMonthsInAboveOut: { months: number; of: number }
  sensitiveCount: number
}

/** Default exclusions before the user reviews transfers (for computing match candidates). */
export function proposeTransferMatches(statements: Statement[]): TransferMatch[] {
  const status = baseStatus(statements)
  const excluded = new Set([...status].filter(([, v]) => v !== 'counted').map(([k]) => k))
  return findTransferMatches(statements, excluded)
}

const CP_PATTERNS = [
  /(?:trf|transfer|tnf|xfer|trsf|mob\s*trf|nip|ft|payment|sent|received|money)\s*(?:to|from|frm|fr|by)\s*[:\-/]?\s*([a-z][a-z .&'-]{1,40})/i,
  /\b(?:to|from)\s*[:\-]?\s*([a-z][a-z .&'-]{1,40})/i,
]
const CP_STOP = /\b(via|ref|reference|for|on|at|with|and|session|nip|trf|transfer|acct|account|bank|opay|palmpay|kuda|moniepoint|gtbank|zenith|access|uba|firstbank|sterling|mfb|plc|ltd|limited|wallet|digital|services)\b.*$/i

/** Extract a counterparty label from a transfer narration. Shown in-app only, never shared. */
export function counterpartyOf(t: Pick<Transaction, 'description' | 'category'>): string | null {
  if (t.category !== 'Transfers') return null
  for (const re of CP_PATTERNS) {
    const m = t.description.match(re)
    if (!m) continue
    let name = m[1].replace(CP_STOP, '').replace(/[^a-z .&'-]/gi, ' ').replace(/\s+/g, ' ').trim()
    const words = name.split(' ').filter((w) => w.length > 1).slice(0, 3)
    name = words.map((w) => w[0].toUpperCase() + w.slice(1).toLowerCase()).join(' ')
    if (name.length >= 3 && !/^(self|me|my|own|the)$/i.test(name)) return name
  }
  return null
}

function lite(t: Transaction): TxnLite {
  return { amountMinor: t.amountMinor, date: t.date, category: t.category, description: t.description }
}

export function analyze(statements: Statement[], matches: TransferMatch[]): Stats {
  const { transactions, status } = prepare(statements, matches)
  const currencyCounts = new Map<string, number>()
  for (const t of transactions) currencyCounts.set(t.currency, (currencyCounts.get(t.currency) ?? 0) + 1)
  const currency = currencyCounts.has('NGN') ? 'NGN' : [...currencyCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'NGN'
  const otherCurrencies = [...currencyCounts.entries()].filter(([c]) => c !== currency).map(([c, count]) => ({ currency: c, count }))

  const inCurrency = transactions.filter((t) => t.currency === currency)
  const nonDup = inCurrency.filter((t) => status.get(t.id) !== 'duplicate')
  const counted = nonDup.filter((t) => status.get(t.id) === 'counted')

  const excluded = { duplicate: 0, failed: 0, reversed: 0, internal: 0 }
  for (const t of inCurrency) {
    const s = status.get(t.id)!
    if (s !== 'counted') excluded[s]++
  }

  const raw = { inMinor: 0, outMinor: 0, count: nonDup.length }
  for (const t of nonDup) {
    if (t.direction === 'credit') raw.inMinor += t.amountMinor
    else raw.outMinor += t.amountMinor
  }

  const ins = counted.filter((t) => t.direction === 'credit')
  const outs = counted.filter((t) => t.direction === 'debit')
  const inMinor = ins.reduce((a, t) => a + t.amountMinor, 0)
  const outMinor = outs.reduce((a, t) => a + t.amountMinor, 0)

  // Coverage: each statement covers its declared period (when it contains the
  // transactions found) or else its first-to-last transaction dates. Gaps between
  // statements are not counted as covered.
  const ranges: [string, string][] = []
  for (const st of statements) {
    const dates = st.transactions.filter((t) => status.get(t.id) !== 'duplicate').map((t) => t.date).sort()
    if (!dates.length) continue
    let lo = dates[0]
    let hi = dates[dates.length - 1]
    const dp = st.declaredPeriod
    if (dp && dp.start <= lo && dp.end >= hi && dayDiff(dp.start, dp.end) <= 3660) {
      lo = dp.start
      hi = dp.end
    }
    ranges.push([lo, hi])
  }
  ranges.sort((a, b) => (a[0] < b[0] ? -1 : 1))
  const merged: [string, string][] = []
  for (const r of ranges) {
    const last = merged[merged.length - 1]
    if (last && r[0] <= addDays(last[1], 1)) {
      if (r[1] > last[1]) last[1] = r[1]
    } else merged.push([r[0], r[1]])
  }
  const coverage = merged.length
    ? { start: merged[0][0], end: merged[merged.length - 1][1], days: merged.reduce((a, [lo, hi]) => a + dayDiff(lo, hi) + 1, 0) }
    : null
  const coveredDays = (from: string, to: string) =>
    merged.reduce((a, [lo, hi]) => {
      const s0 = lo > from ? lo : from
      const e0 = hi < to ? hi : to
      return s0 <= e0 ? a + dayDiff(s0, e0) + 1 : a
    }, 0)

  // Monthly rows across the covered period, marking partial (or uncovered) months.
  const monthly: MonthRow[] = []
  if (coverage) {
    let [y, m] = coverage.start.split('-').map(Number)
    const [ey, em] = coverage.end.split('-').map(Number)
    while (y < ey || (y === ey && m <= em)) {
      const key = `${y}-${String(m).padStart(2, '0')}`
      const dim = daysInMonth(y, m)
      const covered = coveredDays(`${key}-01`, `${key}-${String(dim).padStart(2, '0')}`)
      monthly.push({ month: key, inMinor: 0, outMinor: 0, count: 0, partial: covered < dim, daysCovered: covered })
      m++
      if (m > 12) {
        m = 1
        y++
      }
    }
  }
  const monthIdx = new Map(monthly.map((r, i) => [r.month, i]))
  const dayCounts = new Map<string, number>()
  const weekdayCounts = new Array(7).fill(0)
  for (const t of counted) {
    const row = monthly[monthIdx.get(t.date.slice(0, 7))!]
    if (row) {
      row.count++
      if (t.direction === 'credit') row.inMinor += t.amountMinor
      else row.outMinor += t.amountMinor
    }
    dayCounts.set(t.date, (dayCounts.get(t.date) ?? 0) + 1)
    weekdayCounts[weekday(t.date)]++
  }

  const busiestMonth = monthly.reduce<{ month: string; count: number } | null>(
    (best, r) => (r.count > (best?.count ?? 0) ? { month: r.month, count: r.count } : best),
    null,
  )
  let busiestDay: Stats['busiestDay'] = null
  for (const [date, count] of [...dayCounts.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (!busiestDay || count > busiestDay.count) busiestDay = { date, count }
  }
  const busiestWeekday = weekdayCounts.indexOf(Math.max(...weekdayCounts))

  // Longest streak of consecutive active days.
  const activeDates = [...dayCounts.keys()].sort()
  let longestStreak: Stats['longestStreak'] = null
  let runStart = activeDates[0]
  for (let i = 0; i < activeDates.length; i++) {
    const isBreak = i > 0 && addDays(activeDates[i - 1], 1) !== activeDates[i]
    if (isBreak) runStart = activeDates[i]
    const days = dayDiff(runStart, activeDates[i]) + 1
    if (!longestStreak || days > longestStreak.days) longestStreak = { days, start: runStart, end: activeDates[i] }
  }

  const biggest = (list: Transaction[]) => list.reduce<Transaction | null>((b, t) => (!b || t.amountMinor > b.amountMinor ? t : b), null)
  const sortedOut = outs.map((t) => t.amountMinor).sort((a, b) => a - b)
  const medianOutMinor = sortedOut.length
    ? sortedOut.length % 2
      ? sortedOut[(sortedOut.length - 1) / 2]
      : Math.round((sortedOut[sortedOut.length / 2 - 1] + sortedOut[sortedOut.length / 2]) / 2)
    : 0

  const catMap = new Map<Category, { outMinor: number; count: number }>()
  for (const t of outs) {
    const c = catMap.get(t.category) ?? { outMinor: 0, count: 0 }
    c.outMinor += t.amountMinor
    c.count++
    catMap.set(t.category, c)
  }
  const categories = [...catMap.entries()]
    .map(([category, v]) => ({ category, ...v, share: outMinor ? v.outMinor / outMinor : 0 }))
    .sort((a, b) => b.outMinor - a.outMinor)

  const sumCat = (cat: Category) => outs.filter((t) => t.category === cat).reduce((a, t) => ({ count: a.count + 1, minor: a.minor + t.amountMinor }), { count: 0, minor: 0 })

  const subs = new Map<string, { count: number; minor: number; months: Set<string> }>()
  for (const t of outs) {
    if (t.category !== 'Subscriptions') continue
    const name = subscriptionName(t.description) ?? 'Other subscription'
    const s = subs.get(name) ?? { count: 0, minor: 0, months: new Set<string>() }
    s.count++
    s.minor += t.amountMinor
    s.months.add(t.date.slice(0, 7))
    subs.set(name, s)
  }

  // The small-small threshold is a naira amount, so it only applies to naira statements.
  const smallList = currency === 'NGN' ? outs.filter((t) => t.amountMinor < SMALL_THRESHOLD_MINOR && t.category !== 'Bank Charges') : []

  const cps = new Map<string, { name: string; count: number; inCount: number; outCount: number }>()
  const recipients = new Set<string>()
  for (const t of counted) {
    const name = counterpartyOf(t)
    if (!name) continue
    const key = normaliseDescription(name)
    const c = cps.get(key) ?? { name, count: 0, inCount: 0, outCount: 0 }
    c.count++
    if (t.direction === 'credit') c.inCount++
    else {
      c.outCount++
      recipients.add(key)
    }
    cps.set(key, c)
  }
  const counterparties = [...cps.values()].filter((c) => c.count >= 2).sort((a, b) => b.count - a.count || (a.name < b.name ? -1 : 1)).slice(0, 5)

  const savingsOut = outs.filter((t) => t.category === 'Savings & Investment')
  const savingsIn = ins.filter((t) => t.category === 'Savings & Investment')

  const topFive = [...outs].sort((a, b) => b.amountMinor - a.amountMinor).slice(0, 5).reduce((a, t) => a + t.amountMinor, 0)
  const weekendOut = outs.filter((t) => [0, 6].includes(weekday(t.date))).reduce((a, t) => a + t.amountMinor, 0)
  const fullMonths = monthly.filter((r) => !r.partial && r.count > 0)

  return {
    currency,
    otherCurrencies,
    coverage,
    raw,
    adj: { inMinor, outMinor, netMinor: inMinor - outMinor, count: counted.length, inCount: ins.length, outCount: outs.length },
    excluded,
    biggestIn: biggest(ins) ? lite(biggest(ins)!) : null,
    biggestOut: biggest(outs) ? lite(biggest(outs)!) : null,
    monthly,
    busiestMonth,
    busiestDay,
    weekdayCounts,
    busiestWeekday,
    avgMinor: counted.length ? Math.round((inMinor + outMinor) / counted.length) : 0,
    avgOutMinor: outs.length ? Math.round(outMinor / outs.length) : 0,
    medianOutMinor,
    categories,
    airtime: sumCat('Airtime & Data'),
    subscriptions: [...subs.entries()].map(([name, v]) => ({ name, count: v.count, minor: v.minor, months: v.months.size })).sort((a, b) => b.minor - a.minor),
    charges: sumCat('Bank Charges'),
    small: { count: smallList.length, minor: smallList.reduce((a, t) => a + t.amountMinor, 0), threshold: SMALL_THRESHOLD_MINOR },
    counterparties,
    distinctRecipients: recipients.size,
    transferOutCount: outs.filter((t) => t.category === 'Transfers').length,
    savings: {
      outCount: savingsOut.length,
      outMinor: savingsOut.reduce((a, t) => a + t.amountMinor, 0),
      inCount: savingsIn.length,
      inMinor: savingsIn.reduce((a, t) => a + t.amountMinor, 0),
    },
    activeDays: dayCounts.size,
    longestStreak,
    topFiveOutShare: outMinor ? topFive / outMinor : 0,
    weekendOutShare: outMinor ? weekendOut / outMinor : 0,
    fullMonthsInAboveOut: { months: fullMonths.filter((r) => r.inMinor > r.outMinor).length, of: fullMonths.length },
    sensitiveCount: outs.filter((t) => t.category === 'Betting & Gaming').length,
  }
}
