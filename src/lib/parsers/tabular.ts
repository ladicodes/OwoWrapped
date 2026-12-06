import { categorize } from '../categorize'
import { inferDateOrder, parseDate } from '../dates'
import { parseAmount } from '../money'
import type { ColumnMapping, Direction, Transaction } from '../types'

export type Cell = string
export type Table = Cell[][]

export const MAX_TRANSACTIONS_PER_FILE = 25_000

/** Errors whose message is safe to show (never contains statement content). */
export class ImportError extends Error {}

type Field = keyof ColumnMapping

/** Header aliases, matched against a normalised header cell. */
const ALIASES: Record<Field, RegExp> = {
  date: /^(trans(action)?\.?\s*date|txn\.?\s*date|tran\s*date|posting\s*date|posted\s*date|post\s*date|date\s*posted|book(ing)?\s*date|value\s*date|date(\s*\/?\s*time)?|transaction\s*time|trans\.?\s*time|time)$/,
  description: /^(narration|narrative|description|transaction\s*description|details|transaction\s*details|remarks?|particulars|memo|desc|transaction\s*narration|beneficiary\s*\/?\s*narration|purpose)$/,
  debit: /^(debits?|debit\s*amount|withdrawals?|withdrawal\s*amount|money\s*out|out(flow)?|paid\s*out|dr|debit\s*\(?(ngn|₦)?\)?|debit\(₦\))$/,
  credit: /^(credits?|credit\s*amount|deposits?|lodgements?|money\s*in|in(flow)?|paid\s*in|cr|credit\s*\(?(ngn|₦)?\)?|credit\(₦\))$/,
  amount: /^(amount|amount\s*\(?(ngn|₦)?\)?|transaction\s*amount|txn\s*amount|value)$/,
  type: /^(type|dr\s*\/\s*cr|cr\s*\/\s*dr|debit\s*\/\s*credit|transaction\s*type|txn\s*type|direction)$/,
  balance: /^(balance|balance\s*\(?(ngn|₦)?\)?|closing\s*balance|running\s*balance|balance\s*after|available\s*balance|book\s*balance|bal)$/,
  reference: /^(reference|ref|ref\.?\s*no\.?|reference\s*(no\.?|number|id)|transaction\s*(id|ref(erence)?)|txn\s*(id|ref)|session\s*id|trans\.?\s*ref|cheque\s*no\.?|instrument\s*no\.?)$/,
  currency: /^(currency|ccy|curr)$/,
  status: /^(status|transaction\s*status|txn\s*status|state)$/,
}

const DATE_PREFERENCE = /^(trans(action)?\.?\s*date|txn\.?\s*date|tran\s*date|date(\s*\/?\s*time)?|transaction\s*time)$/

export function normaliseHeader(cell: string): string {
  return cell.toLowerCase().replace(/[_:*#]/g, ' ').replace(/\s+/g, ' ').trim()
}

/** Map a single header row to columns. Returns null if it doesn't look like a transaction header. */
export function mapHeaderRow(row: Cell[]): ColumnMapping | null {
  const found: Partial<ColumnMapping> = {}
  const dateCandidates: number[] = []
  row.forEach((raw, idx) => {
    const h = normaliseHeader(raw ?? '')
    if (!h) return
    for (const field of Object.keys(ALIASES) as Field[]) {
      if (ALIASES[field].test(h)) {
        if (field === 'date') dateCandidates.push(idx)
        else if (found[field] === undefined) found[field] = idx
        break
      }
    }
  })
  if (dateCandidates.length) {
    const preferred = dateCandidates.find((i) => DATE_PREFERENCE.test(normaliseHeader(row[i])))
    found.date = preferred ?? dateCandidates[0]
  }
  const hasMoney = found.amount !== undefined || (found.debit !== undefined && found.credit !== undefined)
  if (found.date === undefined || !hasMoney) return null
  if (found.description === undefined) {
    // Fall back to the widest-looking remaining text column later; use -1 for "none".
    found.description = -1
  }
  return found as ColumnMapping
}

/** Scan the top of a table for the transaction header row. */
export function detectHeader(table: Table, scanRows = 80): { index: number; mapping: ColumnMapping } | null {
  const limit = Math.min(table.length, scanRows)
  for (let i = 0; i < limit; i++) {
    const mapping = mapHeaderRow(table[i])
    if (mapping) return { index: i, mapping }
  }
  return null
}

const SUMMARY_ROW =
  /^(opening\s*balance|closing\s*balance|balance\s*(b\/f|c\/f|brought|carried|as\s*at)|brought\s*forward|carried\s*forward|(sub\s*|grand\s*)?totals?(\s*(debits?|credits?|withdrawals?|deposits?|lodgements?|for\s*the\s*period))?\s*[:.]?\s*$)/i

/** Map a Status cell to a flag. Successful/completed (or empty) → undefined. */
export function statusFlagOf(text: string): Transaction['statusFlag'] {
  const t = text.trim().toLowerCase()
  if (!t || /^(success(ful)?|completed?|approved|posted|done|paid|settled|ok)$/.test(t)) return undefined
  if (/\b(revers(al|ed)?|refund(ed)?)\b/.test(t)) return 'reversed'
  if (/\b(pending|processing|in\s*progress|queued|initiated|awaiting)\b/.test(t)) return 'pending'
  if (/\b(fail(ed|ure)?|declined|unsuccessful|not\s*successful|cancell?ed|rejected|error|expired|aborted)\b/.test(t)) return 'failed'
  return undefined
}

function directionFromType(text: string): Direction | null {
  const t = text.trim().toLowerCase()
  if (!t) return null
  if (/^(dr|d|debit|debits|withdrawal|out|outflow|money\s*out|payment|-)$/.test(t) || /debit/.test(t)) return 'debit'
  if (/^(cr|c|credit|credits|deposit|in|inflow|money\s*in|\+)$/.test(t) || /credit/.test(t)) return 'credit'
  return null
}

export interface NormaliseResult {
  transactions: Transaction[]
  skippedRows: number
  ambiguousRows: number
  warnings: string[]
}

/**
 * Turn table rows (after `headerIndex`) into normalised transactions.
 * Multi-line narrations (rows with text but no date/amount) are appended to the
 * previous transaction's description.
 */
export function normaliseTable(
  table: Table,
  headerIndex: number,
  mapping: ColumnMapping,
  source: string,
  defaultCurrency = 'NGN',
): NormaliseResult {
  const rows = table.slice(headerIndex + 1)
  const order = inferDateOrder(rows.map((r) => r[mapping.date]))
  const warnings: string[] = []
  let skipped = 0
  let ambiguous = 0
  const flagged = { failed: 0, pending: 0, reversed: 0 }
  const headerSignature = table[headerIndex].map(normaliseHeader).join('|')
  // Does the single amount column ever use a sign / DR marker? If so, unsigned amounts are credits.
  const signedColumn =
    mapping.amount !== undefined &&
    rows.some((r) => {
      const a = parseAmount(r[mapping.amount!])
      return !!a && (a.negative || a.marker === 'dr')
    })

  type Pending = Omit<Transaction, 'direction' | 'id'> & { direction: Direction | null }
  const out: Pending[] = []
  // Balances in file order (transactions and balance-only rows such as opening balance),
  // used to infer direction from the running balance once the file's date order is known.
  const seq: { txn: number | null; balance: number; date: string | null }[] = []

  for (let r = 0; r < rows.length; r++) {
    const row = rows[r]
    if (!row || row.every((c) => !c || !String(c).trim())) continue
    // Repeated header (e.g. on later PDF pages / pasted CSV sections).
    if (row.map((c) => normaliseHeader(c ?? '')).join('|') === headerSignature) continue

    const description = (mapping.description >= 0 ? String(row[mapping.description] ?? '') : '').replace(/\s+/g, ' ').trim()
    const date = parseDate(row[mapping.date], order)
    const debit = mapping.debit !== undefined ? parseAmount(row[mapping.debit]) : null
    const credit = mapping.credit !== undefined ? parseAmount(row[mapping.credit]) : null
    const amount = mapping.amount !== undefined ? parseAmount(row[mapping.amount]) : null
    const balance = mapping.balance !== undefined ? parseAmount(row[mapping.balance]) : null
    const balanceMinor = balance ? (balance.negative || balance.marker === 'dr' ? -balance.minor : balance.minor) : undefined
    const hasMoney = (debit && debit.minor > 0) || (credit && credit.minor > 0) || (amount && amount.minor > 0)

    if (!date) {
      if (SUMMARY_ROW.test(description) || SUMMARY_ROW.test(String(row[0] ?? ''))) {
        if (balanceMinor !== undefined) seq.push({ txn: null, balance: balanceMinor, date: null })
        continue
      }
      // Continuation of a wrapped narration.
      if (!hasMoney && description && out.length) {
        const prev = out[out.length - 1]
        prev.description = (prev.description + ' ' + description).trim()
        continue
      }
      if (hasMoney) skipped++
      continue
    }
    if (SUMMARY_ROW.test(description) || !hasMoney) {
      if (balanceMinor !== undefined) seq.push({ txn: null, balance: balanceMinor, date })
      continue
    }

    let direction: Direction | null = null
    let minor = 0
    if (mapping.debit !== undefined || mapping.credit !== undefined) {
      const d = debit?.minor ?? 0
      const c = credit?.minor ?? 0
      if (d > 0 && c > 0) {
        ambiguous++
        continue
      }
      if (d > 0) {
        direction = 'debit'
        minor = d
      } else if (c > 0) {
        direction = 'credit'
        minor = c
      }
    }
    if (!direction && amount && amount.minor > 0) {
      minor = amount.minor
      const typeText = mapping.type !== undefined ? String(row[mapping.type] ?? '') : ''
      direction =
        directionFromType(typeText) ??
        (amount.marker === 'dr' ? 'debit' : amount.marker === 'cr' ? 'credit' : null) ??
        (amount.negative ? 'debit' : null) ??
        (mapping.type === undefined && signedColumn ? 'credit' : null)
    }
    if (minor <= 0) {
      ambiguous++
      continue
    }

    const currencyCell = mapping.currency !== undefined ? String(row[mapping.currency] ?? '').trim().toUpperCase() : ''
    const statusFlag = mapping.status !== undefined ? statusFlagOf(String(row[mapping.status] ?? '')) : undefined
    if (statusFlag) flagged[statusFlag]++
    out.push({
      date,
      description,
      amountMinor: minor,
      direction,
      currency: /^[A-Z]{3}$/.test(currencyCell) ? currencyCell : defaultCurrency,
      reference: mapping.reference !== undefined ? String(row[mapping.reference] ?? '').trim() || undefined : undefined,
      balanceMinor,
      source,
      category: 'Uncategorized',
      statusFlag,
    })
    if (balanceMinor !== undefined) seq.push({ txn: out.length - 1, balance: balanceMinor, date })
    if (out.length > MAX_TRANSACTIONS_PER_FILE) {
      throw new ImportError(`This file has more than ${MAX_TRANSACTIONS_PER_FILE.toLocaleString()} transactions. Please split it into smaller periods.`)
    }
  }

  // Resolve remaining directions from the running balance, in chronological order.
  const newestFirst = isNewestFirst(out.map((t) => t.date))
  for (let k = 0; k < seq.length; k++) {
    const e = seq[k]
    if (e.txn === null || out[e.txn].direction) continue
    const prev = newestFirst ? seq[k + 1] : seq[k - 1]
    if (!prev) continue
    const delta = e.balance - prev.balance
    const t = out[e.txn]
    if (delta === t.amountMinor) t.direction = 'credit'
    else if (delta === -t.amountMinor) t.direction = 'debit'
  }
  const unresolved = out.filter((t) => !t.direction).length
  ambiguous += unresolved
  const transactions: Transaction[] = out
    .filter((t): t is Pending & { direction: Direction } => t.direction !== null)
    .map((t, i) => ({ ...t, id: `${source}:${i}`, description: t.description || '(no description)' }))

  if (mapping.amount !== undefined && mapping.type === undefined && mapping.debit === undefined && !signedColumn && unresolved > 0) {
    warnings.push('The amount column has no minus signs or DR/CR markers, so money in and money out could not always be told apart. Map a Type or Debit/Credit column if the file has one.')
  }
  const flaggedTotal = flagged.failed + flagged.pending + flagged.reversed
  if (flaggedTotal) {
    warnings.push(
      `${flaggedTotal} row(s) are marked ${[flagged.failed && `failed (${flagged.failed})`, flagged.pending && `pending (${flagged.pending})`, flagged.reversed && `reversed (${flagged.reversed})`].filter(Boolean).join(', ')} in the Status column. They appear in raw totals but are left out of adjusted totals.`,
    )
  }
  if (skipped) warnings.push(`${skipped} row(s) had an amount but no readable date and were skipped.`)
  if (ambiguous) warnings.push(`${ambiguous} row(s) could not be classified as money in or out and were skipped.`)

  for (const t of transactions) t.category = categorize(t.description, t.direction)
  return { transactions, skippedRows: skipped, ambiguousRows: ambiguous, warnings }
}

/** True when a file lists its newest transactions first (first date later than last date). */
export function isNewestFirst(dates: string[]): boolean {
  return dates.length > 1 && dates[0] > dates[dates.length - 1]
}

/** Plain text of the rows above the header — used for bank and period detection. */
export function headerAreaText(table: Table, headerIndex: number): string {
  return table
    .slice(0, Math.max(0, headerIndex))
    .map((r) => r.join(' '))
    .join('\n')
    .slice(0, 5000)
}
