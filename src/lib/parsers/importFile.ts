import { reconcile } from '../adjust'
import { detectBank } from '../banks'
import { findDeclaredPeriod } from '../dates'
import type { BankId, ColumnMapping, FileKind, Statement } from '../types'
import { pdfLinesToTable, groupLines } from './pdfLayout'
import { detectHeader, headerAreaText, ImportError, normaliseTable, type Table } from './tabular'

export const MAX_FILE_BYTES = 15 * 1024 * 1024
export const MAX_FILES = 12

export type ImportOutcome =
  | { status: 'ok'; statement: Statement }
  | { status: 'needs-mapping'; table: Table; kind: FileKind; headerText: string }
  | { status: 'needs-password'; incorrect: boolean }
  | { status: 'error'; message: string }

/** Sniff the real type from extension + magic bytes. Never trusts the MIME type alone. */
export async function sniffKind(file: File): Promise<FileKind | null> {
  const name = file.name.toLowerCase()
  const head = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  const isPdf = head[0] === 0x25 && head[1] === 0x50 && head[2] === 0x44 && head[3] === 0x46 // %PDF
  const isZip = head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04 // PK..
  const isOle = head[0] === 0xd0 && head[1] === 0xcf // legacy .xls
  if (isPdf) return 'pdf'
  if (isZip && name.endsWith('.xlsx')) return 'xlsx'
  if (isOle) return null
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    const sample = new Uint8Array(await file.slice(0, 4096).arrayBuffer())
    const utf16 = (sample[0] === 0xff && sample[1] === 0xfe) || (sample[0] === 0xfe && sample[1] === 0xff)
    if (!utf16 && sample.includes(0)) return null // binary, not text
    return 'csv'
  }
  return null
}

let worker: Worker | null = null
let seq = 0
function tableWorker(): Worker {
  if (!worker) worker = new Worker(new URL('../../workers/table.worker.ts', import.meta.url), { type: 'module' })
  return worker
}

export function terminateWorkers() {
  worker?.terminate()
  worker = null
}

function parseInWorker(kind: 'csv' | 'xlsx', buffer: ArrayBuffer): Promise<Table> {
  const w = tableWorker()
  const id = ++seq
  return new Promise((resolve, reject) => {
    const onMessage = (ev: MessageEvent) => {
      if (ev.data?.id !== id) return
      w.removeEventListener('message', onMessage)
      if (ev.data.ok) resolve(ev.data.table)
      else reject(new ImportError(ev.data.error))
    }
    w.addEventListener('message', onMessage)
    w.postMessage({ id, kind, buffer }, [buffer])
  })
}

export async function fileToTable(file: File, kind: FileKind, password?: string): Promise<{ table: Table; headerIndex: number | null; scanned?: boolean }> {
  const buffer = await file.arrayBuffer()
  if (kind === 'pdf') {
    const { extractPdfText } = await import('./pdf')
    const { frags, chars, pages } = await extractPdfText(buffer, password)
    if (chars < 20 * Math.max(1, Math.min(pages, 3))) return { table: [], headerIndex: null, scanned: true }
    const lines = groupLines(frags)
    const result = pdfLinesToTable(lines)
    if (!result) {
      return { table: lines.map((l) => l.cells.map((c) => c.text)), headerIndex: null }
    }
    return result
  }
  const table = await parseInWorker(kind, buffer)
  const header = detectHeader(table)
  return { table, headerIndex: header?.index ?? null }
}

export function buildStatement(args: {
  id: string
  fileLabel: string
  kind: FileKind
  bank: BankId
  table: Table
  headerIndex: number
  mapping: ColumnMapping
}): Statement {
  const { id, fileLabel, kind, bank, table, headerIndex, mapping } = args
  const text = headerAreaText(table, headerIndex)
  const currency = detectCurrency(text + '\n' + (table[headerIndex] ?? []).join(' ')) ?? 'NGN'
  const result = normaliseTable(table, headerIndex, mapping, id, currency)
  const detected = detectBank(text)
  const dates = result.transactions.map((t) => t.date).sort()
  const warnings = [...result.warnings]
  const reconciliation = reconcile(result.transactions)
  if (reconciliation.mismatches > 0) {
    warnings.push(`The running balance does not match the amounts on ${reconciliation.mismatches} of ${reconciliation.checked} checked row(s). Some rows may be misread — please check the preview.`)
  }
  if (currency !== 'NGN') warnings.push(`This statement looks like it is in ${currency}. ${currency} amounts are shown separately and never added to naira totals.`)
  if (detected && bank !== 'other' && detected !== bank) {
    warnings.push('The statement header mentions a different bank from the one you selected. Your selection was kept.')
  }
  return {
    id,
    fileLabel,
    kind,
    bank: bank === 'other' && detected ? detected : bank,
    detectedBank: detected ?? undefined,
    transactions: result.transactions,
    period: dates.length ? { start: dates[0], end: dates[dates.length - 1] } : null,
    declaredPeriod: findDeclaredPeriod(text) ?? undefined,
    warnings,
    skippedRows: result.skippedRows + result.ambiguousRows,
    mapping,
    accountFingerprint: accountFingerprint(text),
    reconciliation,
  }
}

/**
 * Statement currency from the header area. Only returns a non-NGN code when it is
 * stated explicitly (e.g. "Currency: USD", "Amount (USD)") and naira is not mentioned.
 */
/**
 * One-way fingerprint of the account number printed in the statement header, used
 * only to tell whether two uploaded statements are the same account. The number
 * itself is discarded immediately and never displayed, stored or shared.
 */
export function accountFingerprint(headerText: string): string | undefined {
  const m = headerText.match(/\b(?:account|acct|a\/c)\s*(?:no\.?|number|num|#)?\s*[:\-]?\s*(\d[\d\s-]{8,16}\d)\b/i)
  const digits = m?.[1].replace(/\D/g, '')
  if (!digits || digits.length < 10 || digits.length > 16) return undefined
  let h = 0x811c9dc5
  for (const ch of 'owo:' + digits) {
    h ^= ch.charCodeAt(0)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16)
}

export function detectCurrency(text: string): string | null {
  const explicit = text.match(/\b(?:account\s*)?currency\s*[:\-]?\s*(NGN|USD|GBP|EUR)\b/i)
  if (explicit) return explicit[1].toUpperCase()
  const codes = new Set([...text.matchAll(/\(\s*(NGN|USD|GBP|EUR|₦|\$|£|€)\s*\)|\b(USD|GBP|EUR)\s+(?:account|statement)/gi)].map((m) => (m[1] ?? m[2]).toUpperCase()))
  const map: Record<string, string> = { '₦': 'NGN', $: 'USD', '£': 'GBP', '€': 'EUR' }
  const norm = new Set([...codes].map((c) => map[c] ?? c))
  if (norm.size === 1 && !norm.has('NGN') && !/naira|₦|\bNGN\b/i.test(text)) return [...norm][0]
  return null
}

export async function importFile(file: File, opts: { id: string; fileLabel: string; bank: BankId; password?: string }): Promise<ImportOutcome> {
  if (file.size > MAX_FILE_BYTES) return { status: 'error', message: 'This file is larger than 15 MB. Please export a shorter period.' }
  if (file.size === 0) return { status: 'error', message: 'This file is empty.' }
  const kind = await sniffKind(file)
  if (!kind) {
    return {
      status: 'error',
      message: /\.xls$/i.test(file.name)
        ? 'Old .xls files are not supported. Open it and save as .xlsx or .csv.'
        : 'Unsupported file. Please choose a PDF, CSV or XLSX bank statement.',
    }
  }
  try {
    const { table, headerIndex, scanned } = await fileToTable(file, kind, opts.password)
    if (scanned) {
      return { status: 'error', message: 'This PDF looks scanned (it has no selectable text). OwoWrapped does not do OCR, so it cannot read it. Try downloading a digital statement from your banking app.' }
    }
    if (table.length === 0) return { status: 'error', message: 'No rows were found in this file.' }
    if (headerIndex === null) {
      return { status: 'needs-mapping', table, kind, headerText: table.slice(0, 15).map((r) => r.join(' ')).join('\n') }
    }
    const header = detectHeader(table.slice(headerIndex, headerIndex + 1))
    if (!header) return { status: 'needs-mapping', table, kind, headerText: '' }
    const statement = buildStatement({ id: opts.id, fileLabel: opts.fileLabel, kind, bank: opts.bank, table, headerIndex, mapping: header.mapping })
    if (statement.transactions.length === 0) {
      return { status: 'needs-mapping', table, kind, headerText: headerAreaText(table, headerIndex) }
    }
    return { status: 'ok', statement }
  } catch (e) {
    const { PdfPasswordError } = await import('./pdf').catch(() => ({ PdfPasswordError: null }))
    if (PdfPasswordError && e instanceof PdfPasswordError) return { status: 'needs-password', incorrect: e.incorrect }
    // Only our own, data-free messages are shown; library errors get a generic message.
    return { status: 'error', message: e instanceof ImportError ? e.message : 'This file could not be read. It may be damaged or in an unsupported layout.' }
  }
}
