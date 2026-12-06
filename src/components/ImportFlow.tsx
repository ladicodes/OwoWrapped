import { AlertTriangle, ArrowRight, Check, ChevronDown, FileText, KeyRound, Loader2, Shuffle, Table2, Trash2, Upload, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { View } from '../App'
import { proposeTransferMatches } from '../lib/analyze'
import { BANKS, bankById } from '../lib/banks'
import { prettyDate } from '../lib/dates'
import { formatNaira } from '../lib/money'
import { buildStatement, importFile, MAX_FILES } from '../lib/parsers/importFile'
import { detectHeader, mapHeaderRow, type Table } from '../lib/parsers/tabular'
import type { BankId, ColumnMapping, FileKind, Statement, TransferMatch } from '../lib/types'
import { buildWrapped, type Wrapped } from '../lib/wrapped'
import { PrivacyNotice } from './PrivacyNotice'
import { Wordmark } from './Wordmark'

const MAX_TOTAL_TXNS = 50_000
const MAX_MAP_COLUMNS = 40
const MAX_LISTED_MATCHES = 300

type Entry = {
  id: string
  file: File
  name: string
  bank: BankId
  status: 'reading' | 'ok' | 'password' | 'mapping' | 'error'
  statement?: Statement
  table?: Table
  kind?: FileKind
  message?: string
  passwordIncorrect?: boolean
}

let counter = 0

export default function ImportFlow({ onCancel, onReady, onNavigate }: { onCancel: () => void; onReady: (w: Wrapped) => void; onNavigate: (v: View) => void }) {
  const [bank, setBank] = useState<BankId | null>(null)
  const [entries, setEntries] = useState<Entry[]>([])
  const [dragging, setDragging] = useState(false)
  const [matches, setMatches] = useState<TransferMatch[]>([])
  const [error, setError] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const update = useCallback((id: string, patch: Partial<Entry>) => {
    setEntries((list) => list.map((e) => (e.id === id ? { ...e, ...patch } : e)))
  }, [])

  const run = useCallback(
    async (entry: Entry, password?: string) => {
      update(entry.id, { status: 'reading', message: undefined })
      const out = await importFile(entry.file, { id: entry.id, fileLabel: entry.name, bank: entry.bank, password })
      if (out.status === 'ok') update(entry.id, { status: 'ok', statement: out.statement, table: undefined })
      else if (out.status === 'needs-password') update(entry.id, { status: 'password', passwordIncorrect: out.incorrect })
      else if (out.status === 'needs-mapping') update(entry.id, { status: 'mapping', table: out.table, kind: out.kind })
      else update(entry.id, { status: 'error', message: out.message })
    },
    [update],
  )

  const addFiles = (files: FileList | File[]) => {
    setError(null)
    const list = Array.from(files)
    if (!bank) {
      setError('Pick your bank first (or “Other banks”).')
      return
    }
    if (entries.length + list.length > MAX_FILES) {
      setError(`You can add up to ${MAX_FILES} statements at once.`)
      return
    }
    const fresh: Entry[] = list.map((file) => ({ id: `st${++counter}`, file, name: file.name, bank, status: 'reading' }))
    setEntries((cur) => [...cur, ...fresh])
    fresh.forEach((e) => void run(e))
  }

  const ready = useMemo(() => entries.filter((e) => e.status === 'ok' && e.statement), [entries])
  const statements = useMemo(() => ready.map((e) => e.statement!), [ready])
  const busy = entries.some((e) => e.status === 'reading')
  const total = statements.reduce((a, s) => a + s.transactions.length, 0)

  // Recompute transfer candidates when the set of statements changes, keeping earlier decisions.
  const sig = statements.map((s) => s.id + ':' + s.transactions.length).join('|')
  useEffect(() => {
    setMatches((prev) => {
      const decided = new Map(prev.map((m) => [m.id, m.accepted]))
      return proposeTransferMatches(statements).map((m) => (decided.has(m.id) ? { ...m, accepted: decided.get(m.id)! } : m))
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig])

  const unwrap = () => {
    if (total > MAX_TOTAL_TXNS) {
      setError(`That is ${total.toLocaleString()} transactions — the limit is ${MAX_TOTAL_TXNS.toLocaleString()}. Remove a statement or use a shorter period.`)
      return
    }
    onReady(buildWrapped(statements, matches, false))
  }

  return (
    <div className="grain relative min-h-dvh bg-ink text-paper">
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-paper/10 bg-ink/90 px-5 py-4 backdrop-blur sm:px-8">
        <Wordmark className="text-2xl" />
        <button onClick={onCancel} className="flex items-center gap-2 text-sm font-semibold" data-testid="import-cancel">
          <X className="h-4 w-4" aria-hidden /> Cancel & clear
        </button>
      </header>

      <main className="relative z-10 mx-auto max-w-3xl px-5 pb-40 pt-8 sm:px-8">
        <h1 className="text-5xl font-extrabold leading-[0.9] tracking-tight sm:text-7xl">
          Let&apos;s unwrap <span className="font-serif font-normal italic text-lime">your money.</span>
        </h1>
        <PrivacyNotice className="mt-6" />

        {/* STEP 1 */}
        <section className="mt-10" aria-labelledby="s1">
          <h2 id="s1" className="flex items-baseline gap-3 text-xl font-bold"><span className="font-mono text-lime">01</span> Which bank is the statement from?</h2>
          <div className="mt-4 flex flex-wrap gap-2" role="radiogroup" aria-label="Bank">
            {BANKS.map((b) => (
              <button
                key={b.id}
                role="radio"
                aria-checked={bank === b.id}
                data-testid={`bank-${b.id}`}
                onClick={() => setBank(b.id)}
                className={`flex items-center gap-2 border-2 px-3 py-2 text-sm font-bold transition-colors ${bank === b.id ? 'border-lime bg-lime text-ink' : 'border-paper/25 hover:border-paper'}`}
              >
                <span className="h-2.5 w-2.5 rounded-full" style={{ background: b.id === 'other' ? 'currentColor' : b.tone }} aria-hidden />
                {b.name}
              </button>
            ))}
          </div>
          <p className="mt-3 text-xs text-paper/55">All banks use our generic reader for now — no layout is officially verified. You will check a preview before anything is analysed.</p>
        </section>

        {/* STEP 2 */}
        <section className="mt-10" aria-labelledby="s2">
          <h2 id="s2" className="flex items-baseline gap-3 text-xl font-bold"><span className="font-mono text-lime">02</span> Add your statement(s)</h2>
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files) }}
            className={`mt-4 flex flex-col items-center justify-center gap-3 border-2 border-dashed px-6 py-12 text-center transition-colors ${dragging ? 'border-lime bg-lime/10' : 'border-paper/30'} ${!bank ? 'opacity-60' : ''}`}
          >
            <Upload className="h-9 w-9 text-lime" aria-hidden />
            <p className="text-lg font-bold">Drop PDF, CSV or XLSX here</p>
            <p className="text-sm text-paper/60">Up to {MAX_FILES} files · 15 MB each · read on this device only</p>
            <button onClick={() => (bank ? inputRef.current?.click() : setError('Pick your bank first (or “Other banks”).'))} className="mt-2 bg-paper px-5 py-3 font-bold text-ink" data-testid="choose-files">
              Choose files
            </button>
            <input
              ref={inputRef}
              type="file"
              multiple
              accept=".pdf,.csv,.xlsx,application/pdf,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
              className="sr-only"
              data-testid="file-input"
              onChange={(e) => {
                if (e.target.files) addFiles(e.target.files)
                e.target.value = ''
              }}
            />
          </div>
          {error && <p role="alert" className="mt-3 flex items-center gap-2 font-semibold text-coral"><AlertTriangle className="h-4 w-4" aria-hidden />{error}</p>}

          <ul className="mt-6 space-y-4">
            {entries.map((e) => (
              <FileRow
                key={e.id}
                entry={e}
                onRemove={() => setEntries((l) => l.filter((x) => x.id !== e.id))}
                onPassword={(pw) => void run(e, pw)}
                onBank={(b) => {
                  update(e.id, { bank: b, statement: e.statement ? { ...e.statement, bank: b } : undefined })
                }}
                onMapped={(statement) => update(e.id, { status: 'ok', statement, table: undefined })}
              />
            ))}
          </ul>
        </section>

        {/* STEP 3: transfers */}
        {matches.length > 0 && (
          <section className="mt-10" aria-labelledby="s3">
            <h2 id="s3" className="flex items-baseline gap-3 text-xl font-bold"><span className="font-mono text-lime">03</span> Transfers between your own accounts?</h2>
            <p className="mt-2 text-sm text-paper/70">
              These look like money moving between the statements you added (same amount, within a day). Ticked pairs are left out of income and spending so they aren&apos;t counted twice. Uncertain pairs stay counted unless you tick them.
            </p>
            <TransferReview statements={statements} matches={matches} onChange={setMatches} />
          </section>
        )}

        <p className="mt-10 text-sm text-paper/60">
          Curious how the numbers are worked out? <button className="underline" onClick={() => onNavigate('methodology')}>Read the methodology</button>.
        </p>
      </main>

      {/* sticky action */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-paper/15 bg-ink/95 px-5 py-4 backdrop-blur sm:px-8">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4">
          <p className="text-sm text-paper/70" aria-live="polite">
            {busy ? 'Reading on your device…' : ready.length ? `${ready.length} statement${ready.length > 1 ? 's' : ''} · ${total.toLocaleString()} transactions` : 'No statements ready yet'}
          </p>
          <button
            data-testid="unwrap"
            disabled={!ready.length || busy}
            onClick={unwrap}
            className="flex items-center gap-2 bg-lime px-6 py-3 font-extrabold text-ink disabled:cursor-not-allowed disabled:opacity-40"
          >
            Unwrap <ArrowRight className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>
    </div>
  )
}

function FileRow({ entry, onRemove, onPassword, onBank, onMapped }: { entry: Entry; onRemove: () => void; onPassword: (pw: string) => void; onBank: (b: BankId) => void; onMapped: (s: Statement) => void }) {
  const [open, setOpen] = useState(false)
  const [pw, setPw] = useState('')
  const s = entry.statement
  // Raw totals per currency — never mixed.
  const raw = useMemo(() => {
    if (!s) return null
    const by = new Map<string, { inMinor: number; outMinor: number }>()
    for (const t of s.transactions) {
      const c = by.get(t.currency) ?? { inMinor: 0, outMinor: 0 }
      if (t.direction === 'credit') c.inMinor += t.amountMinor
      else c.outMinor += t.amountMinor
      by.set(t.currency, c)
    }
    return [...by.entries()]
  }, [s])
  const fmtAll = (k: 'inMinor' | 'outMinor') => raw!.map(([cur, v]) => formatNaira(v[k], { kobo: true, currency: cur })).join(' + ')

  return (
    <li className="border-2 border-paper/20 bg-ink-2" data-testid="file-row">
      <div className="flex items-start gap-3 p-4">
        <FileText className="mt-1 h-5 w-5 shrink-0 text-lime" aria-hidden />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{entry.name}</p>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-paper/70">
            <label className="flex items-center gap-1">
              <span className="sr-only">Bank for this file</span>
              <select value={entry.bank} onChange={(e) => onBank(e.target.value as BankId)} className="border border-paper/25 bg-ink px-1 py-0.5 text-paper">
                {BANKS.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </label>
            {entry.status === 'reading' && <span className="flex items-center gap-1"><Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />Reading…</span>}
            {entry.status === 'ok' && s && (
              <span className="flex items-center gap-1 text-lime" data-testid="file-ok"><Check className="h-4 w-4" aria-hidden />{s.transactions.length.toLocaleString()} transactions</span>
            )}
            {entry.status === 'mapping' && <span className="flex items-center gap-1 text-ochre"><Table2 className="h-4 w-4" aria-hidden />Needs column mapping</span>}
            {entry.status === 'password' && <span className="flex items-center gap-1 text-ochre"><KeyRound className="h-4 w-4" aria-hidden />Password needed</span>}
            {entry.status === 'error' && <span className="flex items-center gap-1 text-coral"><AlertTriangle className="h-4 w-4" aria-hidden />Can&apos;t read</span>}
          </div>
        </div>
        <button onClick={onRemove} aria-label={`Remove ${entry.name}`} className="p-1 text-paper/60 hover:text-coral"><Trash2 className="h-5 w-5" aria-hidden /></button>
      </div>

      {entry.status === 'error' && <p className="border-t border-paper/10 px-4 py-3 text-sm text-coral" data-testid="file-error">{entry.message}</p>}

      {entry.status === 'password' && (
        <form
          className="flex flex-col gap-2 border-t border-paper/10 p-4 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault()
            if (pw) onPassword(pw)
            setPw('')
          }}
        >
          <label className="flex-1">
            <span className="mb-1 block text-sm">{entry.passwordIncorrect ? 'That password did not work. Try again:' : 'This PDF is locked. Enter its password (used only in this tab, never stored):'}</span>
            <input type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} className="w-full border border-paper/30 bg-ink px-3 py-2" data-testid="pdf-password" />
          </label>
          <div className="flex gap-2 self-end">
            <button type="submit" className="bg-paper px-4 py-2 font-bold text-ink" data-testid="pdf-unlock">Unlock</button>
            <button type="button" onClick={onRemove} className="border border-paper/40 px-4 py-2 font-bold" data-testid="pdf-cancel">Cancel</button>
          </div>
        </form>
      )}

      {entry.status === 'mapping' && entry.table && <MappingEditor entry={entry} onMapped={onMapped} />}

      {entry.status === 'ok' && s && raw && (
        <div className="border-t border-paper/10">
          <div className="grid grid-cols-2 gap-px bg-paper/10 text-sm sm:grid-cols-4">
            <Stat label="Period" value={s.period ? `${prettyDate(s.period.start)} – ${prettyDate(s.period.end)}` : '—'} />
            <Stat label="Money in (raw)" value={fmtAll('inMinor')} />
            <Stat label="Money out (raw)" value={fmtAll('outMinor')} />
            <Stat label="Detected bank" value={s.detectedBank ? bankById(s.detectedBank).name : 'Not detected'} />
          </div>
          {s.warnings.length > 0 && (
            <ul className="space-y-1 px-4 py-3 text-sm text-ochre">
              {s.warnings.map((w) => <li key={w} className="flex gap-2"><AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />{w}</li>)}
            </ul>
          )}
          {s.reconciliation && s.reconciliation.checked > 0 && s.reconciliation.mismatches === 0 && (
            <p className="flex items-center gap-2 px-4 pt-3 text-xs text-lime" data-testid="reconciled"><Check className="h-3.5 w-3.5" aria-hidden />Running balance checks out on all {s.reconciliation.checked.toLocaleString()} checked rows.</p>
          )}
          {s.declaredPeriod && s.period && (s.declaredPeriod.start !== s.period.start || s.declaredPeriod.end !== s.period.end) && (
            <p className="px-4 pb-2 text-xs text-paper/60">Statement header says {prettyDate(s.declaredPeriod.start)} – {prettyDate(s.declaredPeriod.end)}; transactions found span the period above.</p>
          )}
          <button onClick={() => setOpen(!open)} className="flex w-full items-center justify-between px-4 py-3 text-sm font-bold hover:bg-paper/5" aria-expanded={open} data-testid="toggle-preview">
            Preview transactions <ChevronDown className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden />
          </button>
          {open && <Preview statement={s} />}
        </div>
      )}
    </li>
  )
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-ink-2 px-4 py-3">
      <p className="text-[11px] uppercase tracking-wider text-paper/50">{label}</p>
      <p className="tabular mt-0.5 font-bold">{value}</p>
    </div>
  )
}

function Preview({ statement }: { statement: Statement }) {
  const rows = statement.transactions.slice(0, 25)
  return (
    <div className="max-h-96 overflow-auto border-t border-paper/10" data-testid="preview">
      <table className="w-full text-left text-xs">
        <thead className="sticky top-0 bg-ink-2 text-paper/60">
          <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Description</th><th className="px-3 py-2 text-right">In</th><th className="px-3 py-2 text-right">Out</th><th className="px-3 py-2">Category</th></tr>
        </thead>
        <tbody className="tabular">
          {rows.map((t) => (
            <tr key={t.id} className="border-t border-paper/5">
              <td className="whitespace-nowrap px-3 py-1.5">{t.date.slice(2)}</td>
              <td className="max-w-[8.5rem] truncate px-3 py-1.5 sm:max-w-[16rem]" title={t.description}>{t.description}</td>
              <td className="whitespace-nowrap px-3 py-1.5 text-right text-lime">{t.direction === 'credit' ? formatNaira(t.amountMinor, { kobo: true, currency: t.currency }) : ''}</td>
              <td className="whitespace-nowrap px-3 py-1.5 text-right">{t.direction === 'debit' ? formatNaira(t.amountMinor, { kobo: true, currency: t.currency }) : ''}</td>
              <td className="whitespace-nowrap px-3 py-1.5 text-paper/60">{t.category}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {statement.transactions.length > rows.length && <p className="px-3 py-2 text-xs text-paper/50">Showing first {rows.length} of {statement.transactions.length.toLocaleString()}.</p>}
    </div>
  )
}

const FIELDS: { key: keyof ColumnMapping; label: string; required?: boolean }[] = [
  { key: 'date', label: 'Date', required: true },
  { key: 'description', label: 'Description / narration', required: true },
  { key: 'credit', label: 'Money in (credit) column' },
  { key: 'debit', label: 'Money out (debit) column' },
  { key: 'amount', label: 'Single amount column (signed)' },
  { key: 'type', label: 'Type column (DR / CR)' },
  { key: 'balance', label: 'Balance' },
  { key: 'reference', label: 'Reference' },
]

function MappingEditor({ entry, onMapped }: { entry: Entry; onMapped: (s: Statement) => void }) {
  const table = entry.table!
  const guess = detectHeader(table)
  const [headerIdx, setHeaderIdx] = useState(guess?.index ?? 0)
  // Cap rendered columns so a hostile file with thousands of columns can't freeze the tab.
  const width = Math.min(MAX_MAP_COLUMNS, table.slice(0, 60).reduce((m, r) => Math.max(m, r.length), 0))
  const header = table[headerIdx] ?? []
  const [map, setMap] = useState<Partial<ColumnMapping>>(() => guess?.mapping ?? mapHeaderRow(header) ?? {})
  const [err, setErr] = useState<string | null>(null)
  const colName = (i: number) => (header[i] ? `${String.fromCharCode(65 + (i % 26))} · ${header[i].slice(0, 24)}` : `Column ${String.fromCharCode(65 + (i % 26))}`)

  const apply = () => {
    setErr(null)
    if (map.date === undefined || map.description === undefined) return setErr('Choose at least a Date and a Description column.')
    const hasSplit = map.debit !== undefined || map.credit !== undefined
    if (!hasSplit && map.amount === undefined) return setErr('Choose money-in/money-out columns, or a single amount column.')
    const statement = buildStatement({ id: entry.id, fileLabel: entry.name, kind: entry.kind ?? 'csv', bank: entry.bank, table, headerIndex: headerIdx, mapping: map as ColumnMapping })
    if (!statement.transactions.length) return setErr('No transactions could be read with this mapping. Check the header row and columns.')
    onMapped(statement)
  }

  return (
    <div className="space-y-4 border-t border-paper/10 p-4" data-testid="mapping-editor">
      <p className="text-sm text-paper/75">We couldn&apos;t recognise the columns automatically. Tell us which row holds the column titles and what each column means.</p>
      <div className="max-h-56 overflow-auto border border-paper/15">
        <table className="text-xs">
          <tbody>
            {table.slice(0, 30).map((row, i) => (
              <tr key={i} onClick={() => setHeaderIdx(i)} className={`cursor-pointer border-t border-paper/5 ${i === headerIdx ? 'bg-lime/20' : 'hover:bg-paper/5'}`}>
                <td className="px-2 py-1 font-mono text-paper/40">{i + 1}</td>
                {Array.from({ length: width }, (_, c) => <td key={c} className="max-w-[10rem] truncate whitespace-nowrap px-2 py-1">{row[c] ?? ''}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-paper/60">Header row: <strong>{headerIdx + 1}</strong> (tap a row above to change it)</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {FIELDS.map((f) => (
          <label key={f.key} className="text-sm">
            <span className="mb-1 block text-paper/70">{f.label}{f.required ? ' *' : ''}</span>
            <select
              value={map[f.key] === undefined || map[f.key] === -1 ? '' : String(map[f.key])}
              onChange={(e) => setMap((m) => ({ ...m, [f.key]: e.target.value === '' ? undefined : Number(e.target.value) }))}
              className="w-full border border-paper/25 bg-ink px-2 py-2"
            >
              <option value="">— none —</option>
              {Array.from({ length: width }, (_, i) => <option key={i} value={i}>{colName(i)}</option>)}
            </select>
          </label>
        ))}
      </div>
      {err && <p role="alert" className="text-sm font-semibold text-coral">{err}</p>}
      <button onClick={apply} className="bg-lime px-5 py-2.5 font-bold text-ink">Use this mapping</button>
    </div>
  )
}

function TransferReview({ statements, matches, onChange }: { statements: Statement[]; matches: TransferMatch[]; onChange: (m: TransferMatch[]) => void }) {
  const byId = useMemo(() => new Map(statements.flatMap((s) => s.transactions.map((t) => [t.id, t]))), [statements])
  const label = useMemo(() => new Map(statements.map((s, i) => [s.id, `${bankById(s.bank).name} #${i + 1}`])), [statements])
  const [showAll, setShowAll] = useState(false)
  const list = showAll ? matches.slice(0, MAX_LISTED_MATCHES) : matches.slice(0, 8)
  return (
    <div className="mt-4 border-2 border-paper/20" data-testid="transfer-review">
      <div className="flex items-center justify-between border-b border-paper/10 px-4 py-2 text-xs text-paper/60">
        <span>{matches.filter((m) => m.accepted).length} of {matches.length} treated as internal</span>
        <span className="flex gap-3">
          <button className="underline" onClick={() => onChange(matches.map((m) => ({ ...m, accepted: true })))}>Tick all</button>
          <button className="underline" onClick={() => onChange(matches.map((m) => ({ ...m, accepted: false })))}>Untick all</button>
        </span>
      </div>
      <ul>
        {list.map((m) => {
          const d = byId.get(m.debitId)
          const c = byId.get(m.creditId)
          if (!d || !c) return null
          return (
            <li key={m.id} className="border-t border-paper/5 first:border-t-0">
              <label className="flex cursor-pointer items-center gap-3 px-4 py-3 text-sm">
                <input type="checkbox" checked={m.accepted} onChange={(e) => onChange(matches.map((x) => (x.id === m.id ? { ...x, accepted: e.target.checked } : x)))} className="h-4 w-4 accent-lime" />
                <Shuffle className="h-4 w-4 text-paper/50" aria-hidden />
                <span className="tabular flex-1">
                  <strong>{formatNaira(d.amountMinor, { kobo: true, currency: d.currency })}</strong> · {label.get(d.source)} → {label.get(c.source)} · {prettyDate(d.date)}
                </span>
                <span className={`font-mono text-[10px] uppercase ${m.confidence === 'likely' ? 'text-lime' : 'text-ochre'}`}>{m.confidence}</span>
              </label>
            </li>
          )
        })}
      </ul>
      {showAll && matches.length > MAX_LISTED_MATCHES && <p className="border-t border-paper/10 px-4 py-2 text-xs text-paper/60">Showing the first {MAX_LISTED_MATCHES}. Use Tick all / Untick all for the rest.</p>}
      {matches.length > 8 && (
        <button className="w-full border-t border-paper/10 py-2 text-sm font-semibold" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show fewer' : `Show all ${matches.length}`}</button>
      )}
    </div>
  )
}
