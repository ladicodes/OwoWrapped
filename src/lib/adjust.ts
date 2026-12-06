import { FAILED_PATTERN, REVERSAL_PATTERN } from './categorize'
import { dayDiff } from './dates'
import { isNewestFirst } from './parsers/tabular'
import type { Statement, Transaction, TransferMatch, TxnStatus } from './types'

export function normaliseDescription(d: string): string {
  return d.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

function dupKey(t: Transaction): string {
  return [t.date, t.direction, t.amountMinor, t.currency, normaliseDescription(t.description), (t.reference ?? '').toLowerCase()].join('|')
}

/**
 * Duplicate detection, conservative by design.
 *
 * Within one statement: identical rows are duplicates only when they also share
 * the same running balance (two real identical debits can't leave the same
 * balance) or the same non-empty reference — e.g. a row repeated across a PDF
 * page break.
 *
 * Across two statements (only from the same bank):
 *  - If both headers show an account number: same number → overlapping exports
 *    of one account, so identical rows are duplicates; different numbers → never.
 *  - Otherwise we need evidence that the two files really are the same account:
 *    at least 3 identical rows covering ≥ 60% of the rows in their overlapping
 *    dates, or every match confirmed by an identical running balance. Two
 *    different accounts at one bank that merely share a common charge (e.g.
 *    "SMS ALERT CHARGES ₦4") are therefore not merged.
 * Rows are matched one-for-one, so genuine repeats survive.
 */
export function findDuplicates(statements: Statement[]): Set<string> {
  const dups = new Set<string>()
  for (const st of statements) {
    const seen = new Set<string>()
    for (const t of st.transactions) {
      const strong = t.balanceMinor !== undefined ? dupKey(t) + '|bal:' + t.balanceMinor : t.reference ? dupKey(t) + '|ref' : null
      if (!strong) continue
      if (seen.has(strong)) dups.add(t.id)
      else seen.add(strong)
    }
  }
  for (let j = 1; j < statements.length; j++) {
    for (let i = 0; i < j; i++) {
      const A = statements[i]
      const B = statements[j]
      if (A.bank !== B.bank) continue
      if (A.accountFingerprint && B.accountFingerprint && A.accountFingerprint !== B.accountFingerprint) continue
      const live = (s: Statement) => s.transactions.filter((t) => !dups.has(t.id))
      const pool = new Map<string, Transaction[]>()
      for (const t of live(A)) {
        const list = pool.get(dupKey(t)) ?? []
        list.push(t)
        pool.set(dupKey(t), list)
      }
      const pairs: { b: Transaction; confirmed: boolean }[] = []
      for (const t of live(B)) {
        const list = pool.get(dupKey(t))
        const k = list?.findIndex((a) => a.balanceMinor === undefined || t.balanceMinor === undefined || a.balanceMinor === t.balanceMinor) ?? -1
        if (!list || k < 0) continue
        const [a] = list.splice(k, 1)
        pairs.push({ b: t, confirmed: a.balanceMinor !== undefined && a.balanceMinor === t.balanceMinor })
      }
      if (!pairs.length) continue
      const sameAccount = !!A.accountFingerprint && A.accountFingerprint === B.accountFingerprint
      const range = (s: Statement) => {
        const d = live(s).map((t) => t.date).sort()
        return [d[0], d[d.length - 1]] as const
      }
      const [a0, a1] = range(A)
      const [b0, b1] = range(B)
      const lo = a0 > b0 ? a0 : b0
      const hi = a1 < b1 ? a1 : b1
      const inWindow = (s: Statement) => live(s).filter((t) => t.date >= lo && t.date <= hi).length
      const minOverlap = Math.min(inWindow(A), inWindow(B))
      const evidence = (pairs.length >= 3 && pairs.length >= 0.6 * minOverlap) || pairs.every((p) => p.confirmed)
      if (sameAccount || evidence) for (const p of pairs) dups.add(p.b.id)
    }
  }
  return dups
}

/** Chronological neighbour with a running balance (handles newest-first files). */
function previousBalance(list: Transaction[], index: number): number | undefined {
  const step = isNewestFirst(list.map((t) => t.date)) ? 1 : -1
  for (let i = index + step; i >= 0 && i < list.length; i += step) {
    if (list[i].balanceMinor !== undefined) return list[i].balanceMinor
  }
  return undefined
}

/**
 * A row marked failed/pending (narration or Status column) is only excluded when
 * the running balance does not show the money actually moving. If the balance
 * changed by exactly the amount, the row was posted and stays counted.
 */
export function postedByBalance(list: Transaction[], index: number): boolean {
  const t = list[index]
  const prev = previousBalance(list, index)
  if (t.balanceMinor === undefined || prev === undefined) return false
  const delta = t.balanceMinor - prev
  return t.direction === 'debit' ? delta === -t.amountMinor : delta === t.amountMinor
}

/**
 * Running-balance reconciliation for one statement: for every transaction whose
 * chronological predecessor has a balance, the balance must change by exactly
 * the amount (in the right direction). Unposted failed/pending rows with no
 * balance change are not counted as mismatches.
 */
export function reconcile(list: Transaction[]): { checked: number; mismatches: number; order: 'oldest-first' | 'newest-first' } {
  let checked = 0
  let mismatches = 0
  list.forEach((t, i) => {
    const prev = previousBalance(list, i)
    if (t.balanceMinor === undefined || prev === undefined) return
    const delta = t.balanceMinor - prev
    if (delta === 0 && (t.statusFlag === 'failed' || t.statusFlag === 'pending' || FAILED_PATTERN.test(t.description))) return
    checked++
    if (delta !== (t.direction === 'debit' ? -t.amountMinor : t.amountMinor)) mismatches++
  })
  return { checked, mismatches, order: isNewestFirst(list.map((t) => t.date)) ? 'newest-first' : 'oldest-first' }
}

/**
 * Pair reversal/refund credits with the debit they undo: same source, same
 * amount, debit dated 0–14 days before (nearest wins). Unpaired reversal
 * credits stay counted (they are real money in) but keep their
 * 'Refunds & Reversals' category so they are never mistaken for income.
 */
export function findReversals(txns: Transaction[], excluded: Set<string>): Set<string> {
  const reversed = new Set<string>()
  const debits = txns.filter((t) => t.direction === 'debit' && !excluded.has(t.id))
  for (const credit of txns) {
    if (credit.direction !== 'credit' || excluded.has(credit.id) || !REVERSAL_PATTERN.test(credit.description)) continue
    let best: Transaction | null = null
    let bestGap = Infinity
    for (const d of debits) {
      if (reversed.has(d.id) || d.source !== credit.source || d.currency !== credit.currency || d.amountMinor !== credit.amountMinor) continue
      const gap = dayDiff(d.date, credit.date) - (d.statusFlag === 'reversed' ? 0.5 : 0)
      if (gap < -0.5 || gap > 14) continue
      if (gap < bestGap) {
        best = d
        bestGap = gap
      }
    }
    if (best) {
      reversed.add(best.id)
      reversed.add(credit.id)
    }
  }
  return reversed
}

/**
 * Candidate transfers between the user's own uploaded statements: a debit in
 * statement A and a credit in statement B with the same amount and currency,
 * dated within one day. A pair is 'likely' only when each side has exactly one
 * candidate; otherwise the nearest candidate is proposed as 'uncertain'.
 * Likely pairs are accepted by default; uncertain pairs need the user's OK.
 */
export function findTransferMatches(statements: Statement[], excluded: Set<string>): TransferMatch[] {
  if (statements.length < 2) return []
  const all = statements.flatMap((s) => s.transactions).filter((t) => !excluded.has(t.id))
  const debits = all.filter((t) => t.direction === 'debit')
  const credits = all.filter((t) => t.direction === 'credit')
  const creditsByAmount = new Map<string, Transaction[]>()
  for (const c of credits) {
    const k = c.currency + ':' + c.amountMinor
    const list = creditsByAmount.get(k) ?? []
    list.push(c)
    creditsByAmount.set(k, list)
  }
  const candidatesFor = (d: Transaction) =>
    (creditsByAmount.get(d.currency + ':' + d.amountMinor) ?? []).filter((c) => c.source !== d.source && Math.abs(dayDiff(d.date, c.date)) <= 1)
  const debitCountForCredit = new Map<string, number>()
  for (const d of debits) for (const c of candidatesFor(d)) debitCountForCredit.set(c.id, (debitCountForCredit.get(c.id) ?? 0) + 1)

  const usedCredits = new Set<string>()
  const matches: TransferMatch[] = []
  for (const d of debits) {
    const cands = candidatesFor(d).filter((c) => !usedCredits.has(c.id))
    if (!cands.length) continue
    cands.sort((a, b) => Math.abs(dayDiff(d.date, a.date)) - Math.abs(dayDiff(d.date, b.date)))
    const c = cands[0]
    usedCredits.add(c.id)
    const likely = candidatesFor(d).length === 1 && (debitCountForCredit.get(c.id) ?? 0) === 1
    matches.push({ id: `${d.id}>${c.id}`, debitId: d.id, creditId: c.id, confidence: likely ? 'likely' : 'uncertain', accepted: likely })
  }
  return matches
}

export interface Prepared {
  transactions: Transaction[]
  status: Map<string, TxnStatus>
}

/**
 * Statuses before own-account transfers, in this order:
 *  1. duplicate — repeated rows (excluded from raw and adjusted)
 *  2. reversed  — a debit and the reversal/refund credit that undoes it, and any
 *                 row whose Status column says reversed
 *  3. failed    — narration or Status column says failed/declined/pending, unless
 *                 the running balance shows the money moved
 */
export function baseStatus(statements: Statement[]): Map<string, TxnStatus> {
  const transactions = statements.flatMap((s) => s.transactions)
  const status = new Map<string, TxnStatus>()
  for (const t of transactions) status.set(t.id, 'counted')
  const dups = findDuplicates(statements)
  for (const id of dups) status.set(id, 'duplicate')
  for (const id of findReversals(transactions, dups)) status.set(id, 'reversed')
  for (const t of transactions) if (status.get(t.id) === 'counted' && t.statusFlag === 'reversed') status.set(t.id, 'reversed')
  for (const st of statements) {
    st.transactions.forEach((t, i) => {
      const flaggedFailed = t.statusFlag === 'failed' || t.statusFlag === 'pending' || FAILED_PATTERN.test(t.description)
      if (status.get(t.id) === 'counted' && flaggedFailed && !postedByBalance(st.transactions, i)) status.set(t.id, 'failed')
    })
  }
  return status
}

/** Base statuses plus the own-account transfers the user accepted. */
export function prepare(statements: Statement[], matches: TransferMatch[]): Prepared {
  const transactions = statements.flatMap((s) => s.transactions)
  const status = baseStatus(statements)
  for (const m of matches) {
    if (!m.accepted) continue
    if (status.get(m.debitId) === 'counted' && status.get(m.creditId) === 'counted') {
      status.set(m.debitId, 'internal')
      status.set(m.creditId, 'internal')
    }
  }
  return { transactions, status }
}
