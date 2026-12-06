import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { findDuplicates, findReversals, findTransferMatches, prepare, reconcile } from '../src/lib/adjust'
import { analyze, counterpartyOf, proposeTransferMatches } from '../src/lib/analyze'
import { categorize } from '../src/lib/categorize'
import { parseDate, findDeclaredPeriod } from '../src/lib/dates'
import { buildDemo } from '../src/lib/demo'
import { formatCompact, formatNaira, parseAmount } from '../src/lib/money'
import { csvToTable } from '../src/lib/parsers/extractCsv'
import { buildStatement, detectCurrency } from '../src/lib/parsers/importFile'
import { zipUncompressedSize } from '../src/lib/parsers/zipGuard'
import { groupLines, pdfLinesToTable, type TextFrag } from '../src/lib/parsers/pdfLayout'
import { detectHeader, normaliseTable, statusFlagOf } from '../src/lib/parsers/tabular'
import { classify, PERSONALITIES } from '../src/lib/personality'
import { filterAnalyticsEvent } from '../src/analytics'
import { roastLines } from '../src/lib/roast'
import { detectBank } from '../src/lib/banks'
import type { Statement, Transaction } from '../src/lib/types'
import { shareContent } from '../src/lib/share'
import { buildWrapped } from '../src/lib/wrapped'

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url), 'utf8')

function loadCsv(name: string, id = 's1'): Statement {
  const table = csvToTable(fixture(name))
  const header = detectHeader(table)!
  return buildStatement({ id, fileLabel: name, kind: 'csv', bank: 'other', table, headerIndex: header.index, mapping: header.mapping })
}

function tx(p: Partial<Transaction> & Pick<Transaction, 'id' | 'date' | 'amountMinor' | 'direction'>): Transaction {
  return { description: 'X', currency: 'NGN', source: 's1', category: 'Uncategorized', ...p }
}
function st(id: string, transactions: Transaction[]): Statement {
  return { id, fileLabel: id, kind: 'csv', bank: 'other', transactions, period: null, warnings: [], skippedRows: 0, mapping: { date: 0, description: 1 } }
}

describe('money', () => {
  it('parses amounts into integer kobo without float drift', () => {
    expect(parseAmount('₦1,234.56')!.minor).toBe(123456)
    expect(parseAmount('26.88')!.minor).toBe(2688)
    expect(parseAmount('0.1')!.minor).toBe(10)
    expect(parseAmount('1234.565')!.minor).toBe(123457)
    expect(parseAmount(1234.5599999999999)!.minor).toBe(123456)
    expect(parseAmount('(500.00)')).toEqual({ minor: 50000, negative: true, marker: null })
    expect(parseAmount('-1,250.50')).toEqual({ minor: 125050, negative: true, marker: null })
    expect(parseAmount('2,000.00 CR')).toEqual({ minor: 200000, negative: false, marker: 'cr' })
    expect(parseAmount('NGN 5,000')!.minor).toBe(500000)
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('-')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('12/01/2026')).toBeNull()
  })
  it('sums 0.1 ten times exactly', () => {
    let total = 0
    for (let i = 0; i < 10; i++) total += parseAmount('0.10')!.minor
    expect(total).toBe(100)
  })
  it('formats', () => {
    expect(formatNaira(123456789)).toBe('₦1,234,567')
    expect(formatNaira(123456789, { kobo: true })).toBe('₦1,234,567.89')
    expect(formatCompact(420_000_000)).toBe('₦4.2M')
    expect(formatCompact(85_000_000)).toBe('₦850K')
  })
})

describe('dates', () => {
  it('parses common statement formats', () => {
    expect(parseDate('31/01/2026')).toBe('2026-01-31')
    expect(parseDate('01/02/2026')).toBe('2026-02-01') // day-first default
    expect(parseDate('01/02/2026', 'mdy')).toBe('2026-01-02')
    expect(parseDate('31-Jan-2026')).toBe('2026-01-31')
    expect(parseDate('31 JAN 26')).toBe('2026-01-31')
    expect(parseDate('Jan 31, 2026')).toBe('2026-01-31')
    expect(parseDate('2026-01-31T10:00:00')).toBe('2026-01-31')
    expect(parseDate('31/01/2026 14:22:01')).toBe('2026-01-31')
    expect(parseDate('46053')).toBe('2026-01-31')
    expect(parseDate('31/02/2026')).toBeNull()
    expect(parseDate('Opening Balance')).toBeNull()
  })
  it('finds a declared period', () => {
    expect(findDeclaredPeriod('Period: 01/01/2026 to 31/03/2026')).toEqual({ start: '2026-01-01', end: '2026-03-31' })
  })
})

describe('categorisation', () => {
  it('uses clear keywords and falls back to Uncategorized', () => {
    expect(categorize('MTN DATA BUNDLE', 'debit')).toBe('Airtime & Data')
    expect(categorize('NIP TRANSFER CHARGE', 'debit')).toBe('Bank Charges')
    expect(categorize('SCHOOL FEES PAYMENT', 'debit')).toBe('Uncategorized')
    expect(categorize('NETFLIX.COM', 'debit')).toBe('Subscriptions')
    expect(categorize('PIGGYVEST SAVINGS', 'debit')).toBe('Savings & Investment')
    expect(categorize('REVERSAL TRF', 'credit')).toBe('Refunds & Reversals')
    expect(categorize('POS 0391 XYZ', 'debit')).toBe('Uncategorized')
  })
})

describe('generic CSV import (synthetic debit/credit layout)', () => {
  const s = loadCsv('synthetic-debit-credit.csv')
  it('finds the header and maps columns', () => {
    expect(s.mapping).toMatchObject({ date: 0, description: 2, reference: 3, debit: 4, credit: 5, balance: 6 })
  })
  it('normalises every transaction row, skipping opening/closing balance', () => {
    expect(s.transactions).toHaveLength(14)
    expect(s.period).toEqual({ start: '2026-01-02', end: '2026-03-31' })
    expect(s.declaredPeriod).toEqual({ start: '2026-01-01', end: '2026-03-31' })
    const t = s.transactions.find((x) => x.reference === 'REF011')!
    expect(t).toMatchObject({ amountMinor: 1234567, direction: 'debit', date: '2026-02-14', category: 'Food & Drinks' })
  })
  it('computes raw and adjusted totals exactly', () => {
    const stats = analyze([s], [])
    // credits: 250,000 + 50,000 (reversal) + 250,000
    expect(stats.raw.inMinor).toBe(550_000_00)
    // debits: 1500+1500+20000+26.88+7000+50000+3000+12345.67+30000+15000+100
    expect(stats.raw.outMinor).toBe(140_472_55)
    // adjusted removes the reversed pair (50k/50k) and the failed 3,000
    expect(stats.excluded).toMatchObject({ reversed: 2, failed: 1, duplicate: 0 })
    expect(stats.adj.inMinor).toBe(500_000_00)
    expect(stats.adj.outMinor).toBe(87_472_55)
    expect(stats.adj.netMinor).toBe(412_527_45)
    expect(stats.adj.count).toBe(11)
    expect(stats.biggestIn!.amountMinor).toBe(250_000_00)
    expect(stats.biggestOut!.amountMinor).toBe(30_000_00)
    expect(stats.airtime).toEqual({ count: 2, minor: 3_000_00 })
    expect(stats.charges).toEqual({ count: 2, minor: 126_88 })
    expect(stats.subscriptions).toEqual([{ name: 'Netflix', count: 1, minor: 7_000_00, months: 1 }])
    expect(stats.savings.outMinor).toBe(30_000_00)
    // The header declares 01/01–31/03, so all three months are fully covered even though the first transaction is 2 Jan.
    expect(stats.coverage).toEqual({ start: '2026-01-01', end: '2026-03-31', days: 90 })
    expect(stats.monthly.map((m) => m.partial)).toEqual([false, false, false])
    expect(stats.monthly[0].inMinor).toBe(250_000_00)
    expect(stats.counterparties[0]).toMatchObject({ name: 'Test Friend One', count: 2 })
  })
  it('keeps both genuine identical same-day purchases (different balances)', () => {
    expect(s.transactions.filter((t) => t.description === 'MTN DATA BUNDLE')).toHaveLength(2)
    expect(findDuplicates([s]).size).toBe(0)
  })
})

describe('signed amount layout', () => {
  const s = loadCsv('synthetic-signed-amount.csv')
  it('reads negative amounts as debits and parses ISO datetimes', () => {
    expect(s.transactions.map((t) => [t.date, t.direction, t.amountMinor])).toEqual([
      ['2026-03-30', 'credit', 500000],
      ['2026-03-31', 'debit', 20000],
      ['2026-04-01', 'debit', 125050],
    ])
  })
})

describe('header detection errors', () => {
  it('returns null for tables without a recognisable header', () => {
    expect(detectHeader([['foo', 'bar'], ['1', '2']])).toBeNull()
  })
  it('skips rows with both debit and credit filled and reports them', () => {
    const table = [['Date', 'Narration', 'Debit', 'Credit'], ['01/01/2026', 'odd', '5', '5'], ['02/01/2026', 'ok', '5', '']]
    const r = normaliseTable(table, 0, detectHeader(table)!.mapping, 'x')
    expect(r.transactions).toHaveLength(1)
    expect(r.ambiguousRows).toBe(1)
    expect(r.warnings.join(' ')).toMatch(/could not be classified/)
  })
  it('appends wrapped narration lines to the previous transaction', () => {
    const table = [['Date', 'Narration', 'Amount', 'Type'], ['01/01/2026', 'TRF TO', '5,000', 'DR'], ['', 'SOMEONE LONG NAME', '', '']]
    const r = normaliseTable(table, 0, detectHeader(table)!.mapping, 'x')
    expect(r.transactions[0].description).toBe('TRF TO SOMEONE LONG NAME')
    expect(r.transactions[0].direction).toBe('debit')
  })
})

describe('duplicates across overlapping statements', () => {
  it('removes rows repeated in overlapping exports of the same account, one-for-one', () => {
    const a = { ...st('a', [tx({ id: 'a1', date: '2026-01-01', amountMinor: 100, direction: 'debit', source: 'a' }), tx({ id: 'a2', date: '2026-01-01', amountMinor: 100, direction: 'debit', source: 'a' })]), accountFingerprint: 'f1' }
    const b = { ...st('b', [tx({ id: 'b1', date: '2026-01-01', amountMinor: 100, direction: 'debit', source: 'b' }), tx({ id: 'b2', date: '2026-01-01', amountMinor: 100, direction: 'debit', source: 'b' }), tx({ id: 'b3', date: '2026-01-01', amountMinor: 100, direction: 'debit', source: 'b' })]), accountFingerprint: 'f1' }
    expect([...findDuplicates([a, b])].sort()).toEqual(['b1', 'b2'])
    // Different account numbers at the same bank: never merged.
    expect(findDuplicates([a, { ...b, accountFingerprint: 'f2' }]).size).toBe(0)
  })
  it('without account numbers, needs strong overlap evidence', () => {
    const rows = (src: string, n: number) => Array.from({ length: n }, (_, i) => tx({ id: `${src}${i}`, date: `2026-01-${String(i + 1).padStart(2, '0')}`, amountMinor: 1000 + i, direction: 'debit', source: src, description: `ROW ${i}` }))
    // 10 identical rows over the same dates: clearly the same account exported twice.
    expect(findDuplicates([st('a', rows('a', 10)), st('b', rows('b', 10))]).size).toBe(10)
    // Only 2 of 10 overlapping rows match: not enough evidence.
    const b = rows('b', 10).map((t, i) => (i < 8 ? { ...t, description: 'OTHER ' + i } : t))
    expect(findDuplicates([st('a', rows('a', 10)), st('b', b)]).size).toBe(0)
  })
  it('treats same-balance repeats inside one file as duplicates (page-break repeats)', () => {
    const a = st('a', [tx({ id: 'a1', date: '2026-01-01', amountMinor: 100, direction: 'debit', balanceMinor: 900 }), tx({ id: 'a2', date: '2026-01-01', amountMinor: 100, direction: 'debit', balanceMinor: 900 })])
    expect([...findDuplicates([a])]).toEqual(['a2'])
  })
})

describe('reversals', () => {
  it('pairs a reversal with the matching debit within 14 days', () => {
    const txns = [
      tx({ id: 'd', date: '2026-01-01', amountMinor: 500, direction: 'debit' }),
      tx({ id: 'c', date: '2026-01-03', amountMinor: 500, direction: 'credit', description: 'REVERSAL OF TRF' }),
      tx({ id: 'late', date: '2026-03-01', amountMinor: 700, direction: 'credit', description: 'REFUND' }),
    ]
    expect([...findReversals(txns, new Set())].sort()).toEqual(['c', 'd'])
  })
})

describe('internal transfers between uploaded accounts', () => {
  const a = st('a', [tx({ id: 'a1', date: '2026-01-05', amountMinor: 10_000_00, direction: 'debit', source: 'a' }), tx({ id: 'a2', date: '2026-01-09', amountMinor: 2_000_00, direction: 'debit', source: 'a' })])
  const b = st('b', [
    tx({ id: 'b1', date: '2026-01-06', amountMinor: 10_000_00, direction: 'credit', source: 'b' }),
    tx({ id: 'b2', date: '2026-01-09', amountMinor: 2_000_00, direction: 'credit', source: 'b' }),
    tx({ id: 'b3', date: '2026-01-10', amountMinor: 2_000_00, direction: 'credit', source: 'b' }),
  ])
  const matches = findTransferMatches([a, b], new Set())
  it('marks unique pairs likely and ambiguous pairs uncertain', () => {
    expect(matches).toEqual([
      { id: 'a1>b1', debitId: 'a1', creditId: 'b1', confidence: 'likely', accepted: true },
      { id: 'a2>b2', debitId: 'a2', creditId: 'b2', confidence: 'uncertain', accepted: false },
    ])
  })
  it('only excludes accepted pairs from adjusted totals', () => {
    const { status } = prepare([a, b], matches)
    expect(status.get('a1')).toBe('internal')
    expect(status.get('b1')).toBe('internal')
    expect(status.get('a2')).toBe('counted')
    const stats = analyze([a, b], matches)
    expect(stats.adj.inMinor).toBe(4_000_00)
    expect(stats.adj.outMinor).toBe(2_000_00)
    expect(stats.raw.inMinor).toBe(14_000_00)
  })
  it('never matches within one statement', () => {
    expect(findTransferMatches([st('a', [tx({ id: 'x', date: '2026-01-01', amountMinor: 1, direction: 'debit' }), tx({ id: 'y', date: '2026-01-01', amountMinor: 1, direction: 'credit' })])], new Set())).toEqual([])
  })
})

describe('currencies', () => {
  it('does not add USD to NGN totals', () => {
    const s = st('s1', [tx({ id: '1', date: '2026-01-01', amountMinor: 1000, direction: 'credit' }), tx({ id: '2', date: '2026-01-01', amountMinor: 5000, direction: 'credit', currency: 'USD' })])
    const stats = analyze([s], [])
    expect(stats.currency).toBe('NGN')
    expect(stats.adj.inMinor).toBe(1000)
    expect(stats.otherCurrencies).toEqual([{ currency: 'USD', count: 1 }])
  })
})

describe('counterparties', () => {
  it('extracts a label only from transfer narrations', () => {
    expect(counterpartyOf({ description: 'TRF TO JOHN DOE VIA APP', category: 'Transfers' })).toBe('John Doe')
    expect(counterpartyOf({ description: 'MTN DATA', category: 'Airtime & Data' })).toBeNull()
  })
})

describe('PDF layout reconstruction', () => {
  it('rebuilds columns from positioned text', () => {
    const f = (str: string, x: number, y: number, page = 1): TextFrag => ({ str, x, y, width: str.length * 5, page })
    const frags = [
      f('SYNTHETIC BANK STATEMENT', 40, 800),
      f('Date', 40, 700), f('Description', 120, 700), f('Debit', 380, 700), f('Credit', 450, 700), f('Balance', 520, 700),
      f('02/01/2026', 40, 680), f('SALARY', 120, 680), f('100,000.00', 440, 680), f('100,000.00', 515, 680),
      f('03/01/2026', 40, 665), f('MTN DATA', 120, 665), f('1,000.00', 380, 665), f('99,000.00', 520, 665),
      f('Date', 40, 700, 2), f('Description', 120, 700, 2), f('Debit', 380, 700, 2), f('Credit', 450, 700, 2), f('Balance', 520, 700, 2),
      f('04/01/2026', 40, 680, 2), f('BOLT RIDE', 120, 680, 2), f('2,000.00', 380, 680, 2), f('97,000.00', 520, 680, 2),
    ]
    const result = pdfLinesToTable(groupLines(frags))!
    expect(result.headerIndex).toBe(1)
    const header = detectHeader(result.table)!
    const r = normaliseTable(result.table, header.index, header.mapping, 'p')
    expect(r.transactions.map((t) => [t.description, t.direction, t.amountMinor])).toEqual([
      ['SALARY', 'credit', 100_000_00],
      ['MTN DATA', 'debit', 1_000_00],
      ['BOLT RIDE', 'debit', 2_000_00],
    ])
  })
})

describe('bank detection', () => {
  it('detects only from header text and only when unambiguous', () => {
    expect(detectBank('Zenith Bank Plc\nStatement of account')).toBe('zenith')
    expect(detectBank('Zenith Bank ... Access Bank')).toBeNull()
    expect(detectBank('Statement')).toBeNull()
  })
})

describe('demo, personality and roast', () => {
  const demo = buildDemo()
  it('is deterministic', () => {
    expect(JSON.stringify(buildDemo())).toBe(JSON.stringify(demo))
  })
  it('matches demo wallet top-ups as internal transfers and is analysable', () => {
    const matches = proposeTransferMatches(demo)
    expect(matches.length).toBeGreaterThanOrEqual(30)
    const stats = analyze(demo, matches)
    expect(stats.excluded.internal).toBe(matches.filter((m) => m.accepted).length * 2)
    expect(stats.excluded.reversed).toBe(2)
    expect(stats.adj.inMinor).toBeLessThan(stats.raw.inMinor)
    expect(stats.coverage).toMatchObject({ start: '2026-01-01', end: '2026-11-30' })
  })
  it('classifies deterministically with an explanation', () => {
    const stats = analyze(demo, proposeTransferMatches(demo))
    const r = classify(stats)
    expect(Object.keys(PERSONALITIES)).toContain(r.personality.id)
    expect(r.reasons.length).toBeGreaterThan(0)
    expect(classify(stats).personality.id).toBe(r.personality.id)
  })
  it('falls back to Lowkey Legend on a tiny statement', () => {
    const s = st('s1', [tx({ id: '1', date: '2026-01-01', amountMinor: 1000, direction: 'credit' }), tx({ id: '2', date: '2026-01-20', amountMinor: 500, direction: 'debit' })])
    expect(classify(analyze([s], [])).personality.id).toBe('lowkey')
  })
  it('picks Data Minister when airtime dominates', () => {
    const txns = Array.from({ length: 50 }, (_, i) => tx({ id: String(i), date: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`, amountMinor: 500_00, direction: 'debit', category: 'Airtime & Data' }))
    expect(classify(analyze([st('s1', txns)], [])).personality.id).toBe('data')
  })
  it('roasts only with verified stats and never mentions counterparties', () => {
    const stats = analyze(demo, proposeTransferMatches(demo))
    const lines = roastLines(stats, 20)
    expect(lines.length).toBeGreaterThan(0)
    for (const l of lines) for (const name of ['Tolu', 'Chika', 'Kunle', 'Ifeoma', 'Lagoonside']) expect(l).not.toContain(name)
  })
})

describe('privacy-safe share content', () => {
  const demo = buildDemo()
  const w = buildWrapped(demo, proposeTransferMatches(demo), true)
  it('contains no amounts by default and never any narration-derived text', () => {
    const c = shareContent(w, { showAmounts: false })
    const text = JSON.stringify(c)
    expect(c.amounts).toBeNull()
    expect(text).not.toContain('₦')
    for (const t of demo.flatMap((s) => s.transactions)) {
      expect(text).not.toContain(t.description)
    }
    for (const cp of w.stats.counterparties) expect(text).not.toContain(cp.name)
  })
  it('only adds rounded aggregate totals when the user opts in', () => {
    const c = shareContent(w, { showAmounts: true })
    expect(c.amounts!.map((a) => a.label)).toEqual(['Money in', 'Money out'])
    for (const a of c.amounts!) expect(a.value).toMatch(/^₦[\d.]+[KMB]?$/)
  })
})

describe('pre-launch audit regressions: layouts & accuracy', () => {
  const norm = (t: string[][]) => normaliseTable(t, 0, detectHeader(t)!.mapping, 'x')
  it('keeps narrations that merely start with TOTAL, skips real total rows', () => {
    const r = norm([['Date', 'Narration', 'Debit', 'Credit'], ['01/02/2026', 'TOTAL ENERGIES FUEL LEKKI', '15,000.00', ''], ['28/02/2026', 'Total Debits', '15,000.00', ''], ['', 'TOTAL', '15,000.00', '']])
    expect(r.transactions.map((t) => t.description)).toEqual(['TOTAL ENERGIES FUEL LEKKI'])
  })
  it('reads CR/DR markers with or without a space, and as a prefix', () => {
    expect(parseAmount('1,000.00CR')).toEqual({ minor: 100000, negative: false, marker: 'cr' })
    expect(parseAmount('1,000.00 Dr')).toEqual({ minor: 100000, negative: false, marker: 'dr' })
    expect(parseAmount('DR 250.50')).toEqual({ minor: 25050, negative: false, marker: 'dr' })
    const r = norm([['Date', 'Narration', 'Amount'], ['01/02/2026', 'POS', '5,000.00DR'], ['02/02/2026', 'TRF IN', '9,000.00CR']])
    expect(r.transactions.map((t) => t.direction)).toEqual(['debit', 'credit'])
  })
  it('does not guess direction for unsigned amounts with no type/balance', () => {
    const r = norm([['Date', 'Description', 'Amount'], ['01/02/2026', 'POS SHOP', '5,000.00']])
    expect(r.transactions).toHaveLength(0)
    expect(r.warnings.join(' ')).toMatch(/could not always be told apart/)
  })
  it('uses the running balance to classify unsigned amounts', () => {
    const r = norm([['Date', 'Description', 'Amount', 'Balance'], ['01/02/2026', 'Opening Balance', '', '10,000.00'], ['02/02/2026', 'POS SHOP', '2,500.00', '7,500.00'], ['03/02/2026', 'TRF IN', '1,000.00', '8,500.00']])
    expect(r.transactions.map((t) => [t.direction, t.amountMinor])).toEqual([['debit', 250000], ['credit', 100000]])
  })
  it('keeps Status-flagged rows in raw totals but excludes them from adjusted totals', () => {
    const r = norm([['Date', 'Description', 'Amount', 'Type', 'Status'], ['01/02/2026', 'TRF TO X', '5,000', 'Debit', 'Failed'], ['01/02/2026', 'TRF TO X', '5,000', 'Debit', 'Successful'], ['02/02/2026', 'TRF FROM Y', '7,000', 'Credit', 'Pending'], ['03/02/2026', 'TRF TO Z', '2,000', 'Debit', 'Reversed']])
    expect(r.transactions.map((t) => [t.direction, t.amountMinor, t.statusFlag])).toEqual([['debit', 500000, 'failed'], ['debit', 500000, undefined], ['credit', 700000, 'pending'], ['debit', 200000, 'reversed']])
    expect(r.warnings.join(' ')).toMatch(/3 row\(s\) are marked failed \(1\), pending \(1\), reversed \(1\).*raw totals but are left out of adjusted totals/)
    const stats = analyze([st('x', r.transactions.map((t) => ({ ...t, source: 'x' })))], [])
    expect(stats.raw).toMatchObject({ inMinor: 700000, outMinor: 1200000, count: 4 })
    expect(stats.adj).toMatchObject({ inMinor: 0, outMinor: 500000, count: 1 })
    expect(stats.excluded).toMatchObject({ failed: 2, reversed: 1 })
  })
  it('pairs a Status-reversed debit with its separate reversal credit so neither counts', () => {
    const r = norm([['Date', 'Description', 'Amount', 'Type', 'Status'], ['01/02/2026', 'TRF TO X', '5,000', 'Debit', 'Reversed'], ['02/02/2026', 'REVERSAL TRF TO X', '5,000', 'Credit', 'Successful']])
    const stats = analyze([st('x', r.transactions.map((t) => ({ ...t, source: 'x' })))], [])
    expect(stats.adj).toMatchObject({ inMinor: 0, outMinor: 0 })
    expect(stats.raw).toMatchObject({ inMinor: 500000, outMinor: 500000 })
    expect(stats.excluded.reversed).toBe(2)
  })
  it('reads Status values precisely', () => {
    expect(['Successful', 'SUCCESS', 'Completed', '', 'Approved'].map(statusFlagOf)).toEqual([undefined, undefined, undefined, undefined, undefined])
    expect(['Failed', 'Declined', 'Cancelled', 'Pending', 'Processing', 'Reversed', 'Refunded'].map(statusFlagOf)).toEqual(['failed', 'failed', 'failed', 'pending', 'pending', 'reversed', 'reversed'])
  })
  it('newest-first files: balance-inferred directions and reconciliation use chronological order', () => {
    const r = norm([['Date', 'Description', 'Amount', 'Balance'], ['03/02/2026', 'TRF IN', '1,000.00', '8,500.00'], ['02/02/2026', 'POS SHOP', '2,500.00', '7,500.00'], ['01/02/2026', 'Opening Balance', '', '10,000.00']])
    expect(r.transactions.map((t) => t.direction)).toEqual(['credit', 'debit'])
    const rec = reconcile(r.transactions)
    expect(rec).toEqual({ checked: 1, mismatches: 0, order: 'newest-first' })
  })
  it('reconciliation flags a row whose balance does not move by its amount', () => {
    const list = [tx({ id: '1', date: '2026-01-01', amountMinor: 100, direction: 'credit', balanceMinor: 100 }), tx({ id: '2', date: '2026-01-02', amountMinor: 50, direction: 'debit', balanceMinor: 60 }), tx({ id: '3', date: '2026-01-03', amountMinor: 10, direction: 'debit', balanceMinor: 50 })]
    expect(reconcile(list)).toEqual({ checked: 2, mismatches: 1, order: 'oldest-first' })
  })
  it('compact amounts never show 1000K / 1000M', () => {
    expect(formatCompact(999_950_00)).toBe('₦1M')
    expect(formatCompact(999_999_999_00)).toBe('₦1B')
    expect(formatCompact(1_500_000_00)).toBe('₦1.5M')
    expect(formatCompact(9_999_00)).toBe('₦9,999')
    expect(formatCompact(10_000_00)).toBe('₦10K')
    expect(formatCompact(-2_340_000_00, 'USD')).toBe('-USD 2.3M')
  })
  it('handles repeated CSV headers, multi-line narrations, missing description column and mixed date formats', () => {
    const r = norm([
      ['Txn Date', 'Debit', 'Credit', 'Balance'],
      ['31-Jan-26', '1,000.00', '', '9,000.00'],
      ['Txn Date', 'Debit', 'Credit', 'Balance'],
      ['Feb 2, 2026', '', '500.00', '9,500.00'],
      ['2026-02-03 14:22:11', '(200.00)', '', '9,300.00'],
    ])
    expect(r.transactions.map((t) => [t.date, t.direction, t.amountMinor, t.description])).toEqual([
      ['2026-01-31', 'debit', 100000, '(no description)'],
      ['2026-02-02', 'credit', 50000, '(no description)'],
      ['2026-02-03', 'debit', 20000, '(no description)'],
    ])
  })
  it('never merges same-looking rows from two different banks; same bank needs matching balances', () => {
    const mk = (id: string, bank: Statement['bank'], balanceMinor?: number): Statement => ({
      ...st(id, [tx({ id: id + ':0', date: '2026-01-31', description: 'SMS ALERT CHARGES', amountMinor: 400, direction: 'debit', source: id, balanceMinor })]),
      bank,
    })
    expect(findDuplicates([mk('a', 'gtbank'), mk('b', 'zenith')]).size).toBe(0)
    expect(findDuplicates([mk('a', 'gtbank', 100), mk('b', 'gtbank', 999)]).size).toBe(0)
    expect([...findDuplicates([mk('a', 'gtbank', 100), mk('b', 'gtbank', 100)])]).toEqual(['b:0'])
  })
  it('counts a "failed" row the running balance shows was actually posted', () => {
    const s = st('s1', [
      tx({ id: 'a', date: '2026-01-01', amountMinor: 1000_00, direction: 'credit', balanceMinor: 1000_00 }),
      tx({ id: 'b', date: '2026-01-02', amountMinor: 300_00, direction: 'debit', description: 'FAILED TRANSFER FEE', balanceMinor: 700_00 }),
      tx({ id: 'c', date: '2026-01-03', amountMinor: 200_00, direction: 'debit', description: 'FAILED POS', balanceMinor: 700_00 }),
    ])
    const { status } = prepare([s], [])
    expect(status.get('b')).toBe('counted')
    expect(status.get('c')).toBe('failed')
  })
  it('labels explicitly non-naira statements and keeps them out of naira totals', () => {
    const table = [['Account Currency: USD'], ['Date', 'Narration', 'Debit', 'Credit'], ['01/02/2026', 'WIRE IN', '', '100.00']]
    const s = buildStatement({ id: 'u', fileLabel: 'u', kind: 'csv', bank: 'other', table, headerIndex: 1, mapping: detectHeader(table.slice(1))!.mapping })
    expect(s.transactions[0].currency).toBe('USD')
    expect(s.warnings.join(' ')).toMatch(/USD/)
    const stats = analyze([s], [])
    expect(stats.currency).toBe('USD')
    expect(detectCurrency('Statement of Account\nCurrency: NGN')).toBe('NGN')
    expect(detectCurrency('Amount (₦)')).toBeNull()
    expect(detectCurrency('Statement of account')).toBeNull()
  })
  it('uses the declared statement period for coverage, and gaps between statements are not covered', () => {
    const table = [['Period: 01/01/2026 to 31/01/2026'], ['Date', 'Narration', 'Debit', 'Credit'], ['03/01/2026', 'X', '', '100.00'], ['29/01/2026', 'Y', '50.00', '']]
    const jan = buildStatement({ id: 'p', fileLabel: 'p', kind: 'csv', bank: 'other', table, headerIndex: 1, mapping: detectHeader(table.slice(1))!.mapping })
    const stats = analyze([jan], [])
    expect(stats.coverage).toEqual({ start: '2026-01-01', end: '2026-01-31', days: 31 })
    expect(stats.monthly[0].partial).toBe(false)
    const mar = st('m', [tx({ id: 'm1', date: '2026-03-01', amountMinor: 1, direction: 'credit', source: 'm' }), tx({ id: 'm2', date: '2026-03-31', amountMinor: 1, direction: 'debit', source: 'm' })])
    const both = analyze([jan, mar], [])
    expect(both.coverage!.days).toBe(62)
    expect(both.monthly.map((m) => [m.month, m.partial, m.daysCovered])).toEqual([['2026-01', false, 31], ['2026-02', true, 0], ['2026-03', false, 31]])
  })
  it('never labels money received as income unless the narration says salary', () => {
    const s = st('s1', [tx({ id: '1', date: '2026-01-01', amountMinor: 1000, direction: 'credit', description: 'TRF FROM SOMEONE', category: categorize('TRF FROM SOMEONE', 'credit') })])
    expect(s.transactions[0].category).toBe('Transfers')
    expect(categorize('SALARY JAN', 'credit')).toBe('Salary (labelled)')
  })
  it('rejects zip archives whose uncompressed size is excessive (zip bomb guard)', () => {
    expect(zipUncompressedSize(new Uint8Array([1, 2, 3]))).toBeNull()
  })
})

describe('zip guard on the synthetic XLSX fixture', () => {
  it('sums uncompressed sizes from the central directory', () => {
    const buf = new Uint8Array(readFileSync(new URL('./fixtures/synthetic-wallet.xlsx', import.meta.url)))
    const r = zipUncompressedSize(buf)!
    expect(r.entries).toBe(5)
    expect(r.bytes).toBeGreaterThan(1000)
    expect(r.bytes).toBeLessThan(10_000)
  })
})

describe('analytics filter', () => {
  const ev = (url: string, type = 'pageview') => ({ type, url })
  it('only passes consented public page views, stripped of query/hash', () => {
    const ok = { suspended: false, consent: 'granted' as const }
    expect(filterAnalyticsEvent(ev('https://x.app/?a=1#b'), ok)).toEqual({ type: 'pageview', url: 'https://x.app/' })
    expect(filterAnalyticsEvent(ev('https://x.app/privacy'), ok)!.url).toBe('https://x.app/privacy')
    expect(filterAnalyticsEvent(ev('https://x.app/other'), ok)).toBeNull()
    expect(filterAnalyticsEvent(ev('https://x.app/', 'event'), ok)).toBeNull()
    expect(filterAnalyticsEvent(ev('https://x.app/'), { suspended: true, consent: 'granted' })).toBeNull()
    expect(filterAnalyticsEvent(ev('https://x.app/'), { suspended: false, consent: 'denied' })).toBeNull()
    expect(filterAnalyticsEvent(ev('https://x.app/'), { suspended: false, consent: null })).toBeNull()
    expect(filterAnalyticsEvent(ev('not a url'), ok)).toBeNull()
  })
})

describe('PDF layout with right-aligned amounts and wrapped narration', () => {
  it('assigns right-aligned numbers to the correct columns', () => {
    const f = (str: string, x: number, y: number, w = str.length * 5): TextFrag => ({ str, x, y, width: w, page: 1 })
    const frags = [
      f('Date', 40, 700), f('Narration', 120, 700), f('Debit', 380, 700, 25), f('Credit', 450, 700, 30), f('Balance', 520, 700, 35),
      f('02/01/2026', 40, 680), f('TRF TO SOMEONE WITH A VERY', 120, 680), f('1,000.00', 365, 680, 40), f('99,000.00', 510, 680, 45),
      f('LONG NAME', 120, 668),
      f('03/01/2026', 40, 650), f('REVERSAL', 120, 650), f('1,000.00', 440, 650, 40), f('100,000.00', 505, 650, 50),
    ]
    const { table } = pdfLinesToTable(groupLines(frags))!
    const header = detectHeader(table)!
    const r = normaliseTable(table, header.index, header.mapping, 'p')
    expect(r.transactions.map((t) => [t.description, t.direction, t.amountMinor, t.balanceMinor])).toEqual([
      ['TRF TO SOMEONE WITH A VERY LONG NAME', 'debit', 100000, 9900000],
      ['REVERSAL', 'credit', 100000, 10000000],
    ])
  })
})
