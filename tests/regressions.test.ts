import { it, expect } from 'vitest'
import { formatCompact } from '../src/lib/money'
import { detectHeader, normaliseTable } from '../src/lib/parsers/tabular'
import { findDuplicates } from '../src/lib/adjust'
import { analyze } from '../src/lib/analyze'
import type { Statement } from '../src/lib/types'
const norm = (t: string[][]) => normaliseTable(t, 0, detectHeader(t)!.mapping, 'x')
it('Q1 newest-first file: balance-inferred direction is correct', () => {
  const r = norm([['Date','Description','Amount','Balance'],['03/02/2026','TRF IN','1,000.00','8,500.00'],['02/02/2026','POS SHOP','2,500.00','7,500.00'],['01/02/2026','Opening Balance','','10,000.00']])
  expect(r.transactions.map(t => t.direction)).toEqual(['credit','debit'])
})
it('Q2 compact rounding never shows 1000K', () => { expect(formatCompact(999_950_00)).toBe('₦1M') })
it('Q3 status Reversed debit + reversal credit row is not counted as income', () => {
  const r = norm([['Date','Description','Amount','Type','Status'],['01/02/2026','TRF TO X','5,000','Debit','Reversed'],['02/02/2026','REVERSAL TRF TO X','5,000','Credit','Successful']])
  const st: Statement = { id: 'x', fileLabel: 'x', kind: 'csv', bank: 'opay', period: null, warnings: [], skippedRows: 0, mapping: { date: 0, description: 1 }, transactions: r.transactions }
  const s = analyze([st], [])
  expect(s.adj.inMinor).toBe(0)
})
it('Q4 two different accounts at the same bank without balances: no false duplicates', () => {
  const mk = (id: string, rows: [string, string, number][]): Statement => ({ id, fileLabel: id, kind: 'csv', bank: 'gtbank', period: null, warnings: [], skippedRows: 0, mapping: { date: 0, description: 1 },
    transactions: rows.map(([date, description, amountMinor], i) => ({ id: `${id}:${i}`, date, description, amountMinor, direction: 'debit' as const, currency: 'NGN', source: id, category: 'Uncategorized' as const })) })
  const a = mk('a', [['2026-01-31','SMS ALERT CHARGES',400],['2026-01-05','POS SHOP A',150000],['2026-01-09','TRF TO JOHN',500000],['2026-01-20','UBER',320000]])
  const b = mk('b', [['2026-01-31','SMS ALERT CHARGES',400],['2026-01-06','POS SHOP B',90000],['2026-01-11','TRF TO MARY',250000],['2026-01-22','BOLT',210000]])
  expect(findDuplicates([a, b]).size).toBe(0)
})

import { accountFingerprint, buildStatement } from '../src/lib/parsers/importFile'
import { shareContent } from '../src/lib/share'
import { buildWrapped } from '../src/lib/wrapped'

it('account fingerprint: stable, one-way, distinguishes accounts', () => {
  const a = accountFingerprint('Account Number: 0123456789\nPeriod ...')
  expect(a).toBe(accountFingerprint('ACCT NO 012-345-6789'))
  expect(a).not.toBe(accountFingerprint('Account No: 0123456780'))
  expect(a).not.toContain('0123456789')
  expect(accountFingerprint('Statement of account')).toBeUndefined()
  expect(accountFingerprint('Account Number: 1234')).toBeUndefined()
})

it('statements of two different accounts at one bank (account numbers differ) never merge', () => {
  const mk = (id: string, acct: string) => {
    const table = [[`Account Number: ${acct}`], ['Date', 'Narration', 'Debit', 'Credit'], ['31/01/2026', 'SMS ALERT CHARGES', '4.00', ''], ['05/01/2026', 'POS', '1,500.00', ''], ['09/01/2026', 'UBER', '3,200.00', '']]
    return buildStatement({ id, fileLabel: id, kind: 'csv', bank: 'gtbank', table, headerIndex: 1, mapping: detectHeader(table.slice(1))!.mapping })
  }
  expect(findDuplicates([mk('a', '0011223344'), mk('b', '0099887766')]).size).toBe(0)
  expect(findDuplicates([mk('a', '0011223344'), mk('b', '0011223344')]).size).toBe(3)
})

it('USD-only statement: totals, share card and small-small never use naira', () => {
  const table = [['Currency: USD'], ['Date', 'Narration', 'Debit', 'Credit'], ['01/02/2026', 'WIRE IN', '', '1,200.50'], ['02/02/2026', 'CARD', '20.00', '']]
  const s = buildStatement({ id: 'u', fileLabel: 'u', kind: 'csv', bank: 'other', table, headerIndex: 1, mapping: detectHeader(table.slice(1))!.mapping })
  const w = buildWrapped([s], [], false)
  expect(w.stats.currency).toBe('USD')
  expect(w.stats.adj).toMatchObject({ inMinor: 120050, outMinor: 2000 })
  expect(w.stats.small.count).toBe(0)
  const c = shareContent(w, { showAmounts: true })
  expect(c.amounts!.map((a) => a.value)).toEqual(['USD 1,201', 'USD 20'])
})

it('mixed-currency file: naira totals exclude the USD rows exactly', () => {
  const table = [['Date', 'Narration', 'Debit', 'Credit', 'Currency'], ['01/02/2026', 'A', '', '1,000.00', 'NGN'], ['01/02/2026', 'B', '', '50.00', 'USD'], ['02/02/2026', 'C', '250.25', '', 'NGN']]
  const s = buildStatement({ id: 'm', fileLabel: 'm', kind: 'csv', bank: 'other', table, headerIndex: 0, mapping: detectHeader(table)!.mapping })
  const st = analyze([s], [])
  expect(st.currency).toBe('NGN')
  expect(st.adj).toMatchObject({ inMinor: 100000, outMinor: 25025, netMinor: 74975 })
  expect(st.raw.count).toBe(2)
  expect(st.otherCurrencies).toEqual([{ currency: 'USD', count: 1 }])
})

it('reconciliation of the synthetic CSV fixture: every balance checks out, totals tie to closing balance', async () => {
  const { readFileSync } = await import('node:fs')
  const { csvToTable } = await import('../src/lib/parsers/extractCsv')
  const table = csvToTable(readFileSync(new URL('./fixtures/synthetic-debit-credit.csv', import.meta.url), 'utf8'))
  const h = detectHeader(table)!
  const s = buildStatement({ id: 'f', fileLabel: 'f', kind: 'csv', bank: 'other', table, headerIndex: h.index, mapping: h.mapping })
  // 14 rows; the failed row (balance unchanged) is not a mismatch.
  expect(s.reconciliation).toEqual({ checked: 12, mismatches: 0, order: 'oldest-first' }) // 14 rows − first (no earlier balance) − unposted failed row
  // Opening 10,000.00 + posted credits − posted debits = closing 422,527.45
  const posted = s.transactions.filter((t) => !/FAILED/.test(t.description))
  const net = posted.reduce((a, t) => a + (t.direction === 'credit' ? t.amountMinor : -t.amountMinor), 0)
  expect(10_000_00 + net).toBe(422_527_45)
  expect(s.warnings.join(' ')).not.toMatch(/running balance does not match/)
})

it('analytics is opt-in only for European time zones', async () => {
  const { consentRequired } = await import('../src/analytics')
  expect(consentRequired('Africa/Lagos')).toBe(false)
  expect(consentRequired('America/New_York')).toBe(false)
  expect(consentRequired('Europe/London')).toBe(true)
  expect(consentRequired('Europe/Berlin')).toBe(true)
  expect(consentRequired('Atlantic/Canary')).toBe(true)
})
