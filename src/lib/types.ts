export type Direction = 'credit' | 'debit'

export type Category =
  | 'Airtime & Data'
  | 'Bank Charges'
  | 'Subscriptions'
  | 'Food & Drinks'
  | 'Transport'
  | 'Bills & Utilities'
  | 'Shopping'
  | 'Betting & Gaming'
  | 'Savings & Investment'
  | 'Cash Withdrawal'
  | 'Transfers'
  | 'Salary (labelled)'
  | 'Refunds & Reversals'
  | 'Uncategorized'

/** Normalised transaction. All money is integer minor units (kobo for NGN). */
export interface Transaction {
  id: string
  /** ISO calendar date, YYYY-MM-DD. */
  date: string
  description: string
  /** Always positive. Direction carries the sign. */
  amountMinor: number
  direction: Direction
  currency: string
  reference?: string
  balanceMinor?: number
  /** Statement (file) id this transaction came from. */
  source: string
  category: Category
  /** From a Status column, when the statement has one. Such rows stay in raw totals and are excluded from adjusted ones. */
  statusFlag?: 'failed' | 'pending' | 'reversed'
}

/**
 * Why a transaction is (or is not) counted in adjusted activity.
 *  - counted: part of adjusted totals
 *  - duplicate: the same row appeared in another overlapping statement (excluded everywhere)
 *  - failed: description says failed/declined (excluded from adjusted)
 *  - reversed: a debit + its matching reversal credit (both excluded from adjusted)
 *  - internal: confirmed transfer between two of the user's own uploaded statements
 */
export type TxnStatus = 'counted' | 'duplicate' | 'failed' | 'reversed' | 'internal'

export interface ColumnMapping {
  date: number
  description: number
  debit?: number
  credit?: number
  amount?: number
  type?: number
  balance?: number
  reference?: number
  currency?: number
  status?: number
}

export type BankId =
  | 'gtbank'
  | 'access'
  | 'zenith'
  | 'firstbank'
  | 'uba'
  | 'opay'
  | 'palmpay'
  | 'kuda'
  | 'moniepoint'
  | 'sterling'
  | 'other'

export type FileKind = 'pdf' | 'csv' | 'xlsx'

export interface Statement {
  id: string
  fileLabel: string
  kind: FileKind
  bank: BankId
  detectedBank?: BankId
  transactions: Transaction[]
  period: { start: string; end: string } | null
  /** Period printed on the statement header, if found. */
  declaredPeriod?: { start: string; end: string }
  warnings: string[]
  skippedRows: number
  mapping: ColumnMapping
  /** One-way fingerprint of an account number found in the header (the number itself is never kept). */
  accountFingerprint?: string
  /** Running-balance check: consecutive rows whose balance change equals the amount. */
  reconciliation?: { checked: number; mismatches: number; order: 'oldest-first' | 'newest-first' }
}

export interface TransferMatch {
  id: string
  debitId: string
  creditId: string
  confidence: 'likely' | 'uncertain'
  /** Whether the user (or the default) treats this pair as an internal transfer. */
  accepted: boolean
}
