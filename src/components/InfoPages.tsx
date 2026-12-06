import { ArrowLeft } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { analyticsStatus, setConsent } from '../analytics'
import type { View } from '../App'
import { SMALL_THRESHOLD_MINOR } from '../lib/analyze'
import { formatNaira } from '../lib/money'
import { Footer } from './Home'
import { PrivacyNotice } from './PrivacyNotice'
import { Wordmark } from './Wordmark'

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-paper/15 py-8">
      <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h2>
      <div className="mt-4 space-y-3 leading-relaxed text-paper/80 [&_li]:ml-5 [&_li]:list-disc [&_strong]:text-paper">{children}</div>
    </section>
  )
}

export default function InfoPage({ page, onBack, onNavigate }: { page: 'privacy' | 'methodology'; onBack: () => void; onNavigate: (v: View) => void }) {
  return (
    <div className="grain relative min-h-dvh bg-ink text-paper">
      <header className="relative z-10 mx-auto flex max-w-4xl items-center justify-between px-5 py-5 sm:px-8">
        <button onClick={onBack} className="flex items-center gap-2 font-semibold"><ArrowLeft className="h-4 w-4" aria-hidden />Back</button>
        <Wordmark className="text-2xl" />
      </header>
      <main className="relative z-10 mx-auto max-w-4xl px-5 pb-20 sm:px-8">{page === 'privacy' ? <Privacy /> : <Methodology />}</main>
      <Footer onNavigate={onNavigate} />
    </div>
  )
}

function Privacy() {
  return (
    <article>
      <h1 className="mt-6 text-5xl font-extrabold leading-[0.9] tracking-tight sm:text-7xl">Privacy, <span className="font-serif font-normal italic text-lime">plainly.</span></h1>
      <PrivacyNotice className="mt-8" />
      <Section title="How your statement is processed">
        <ul>
          <li>OwoWrapped is a static website. There is <strong>no OwoWrapped backend, database or account system</strong>.</li>
          <li>When you choose a file, your browser reads it into memory on your device. PDFs are read with PDF.js, CSVs with Papa Parse and XLSX files with read-excel-file — all bundled with the site, running locally, partly in background browser workers.</li>
          <li>The analysis (totals, categories, personality, roasts) is plain JavaScript running in your tab. <strong>Your statement, its contents and your results are never uploaded</strong> to us or to anyone else.</li>
          <li>We never ask for, and you should never enter, your BVN, NIN, PIN, OTP, internet-banking password or card details. A PDF password, if your statement has one, is used only to open that file in your tab and is not stored.</li>
          <li>Statement text is treated as untrusted input and displayed as plain text only.</li>
          <li>If a statement header shows an account number, it is immediately turned into a one-way fingerprint in memory, only to tell whether two uploaded statements are the same account. The number itself is not displayed, kept or shared.</li>
        </ul>
      </Section>
      <Section title="What is stored">
        <ul>
          <li>Statement data and results are kept only in the page&apos;s memory. We do not use localStorage, sessionStorage, IndexedDB, cookies or caches for financial data.</li>
          <li>The only thing that can be saved in your browser is your analytics choice, and only if you change it below. It contains no financial information.</li>
          <li>Share images are generated on your device and only leave it if you choose to download or share them.</li>
        </ul>
      </Section>
      <Section title="How to clear your data">
        <ul>
          <li>Press <strong>Cancel &amp; clear</strong>, <strong>Exit</strong> (✕) or <strong>Start over &amp; clear</strong> — the data is dropped from memory.</li>
          <li>Refreshing or closing the tab also clears everything.</li>
          <li>To remove a saved analytics choice, clear this site&apos;s data in your browser settings.</li>
        </ul>
      </Section>
      <Section title="Website analytics">
        <ul>
          <li>We use Vercel Web Analytics to count anonymous page views of three public pages only: the homepage, this privacy page and the methodology page. It uses no cookies and stores no identifier on your device. Vercel processes these page views under its own privacy terms.</li>
          <li><strong>Where it is on by default:</strong> for most visitors. <strong>Where it is off until you opt in:</strong> if your device&apos;s time zone is in Europe (EU/EEA, UK, Switzerland), where prior consent is commonly required. The time zone is checked on your device and never sent.</li>
          <li>If your browser sends <strong>Global Privacy Control</strong> or <strong>Do Not Track</strong>, analytics stays off.</li>
          <li>Analytics is paused completely while you import a statement and while results are open. No custom events are sent.</li>
          <li>Analytics never receives statement contents, file names, account details, amounts, transaction descriptions, counterparties, money personalities or any results. We never put financial information in URLs.</li>
          <li>Turning it off changes nothing about how the app works.</li>
        </ul>
        <ConsentControl />
      </Section>
      <Section title="Network requests">
        <p>All code, fonts and parsing libraries are served from this site itself. A Content Security Policy restricts the page to talking only to its own origin. While your statement is analysed, OwoWrapped makes no network requests that carry your data.</p>
      </Section>
      <Section title="Honest limits">
        <p>We work hard to keep this private, but no software is perfectly secure, and your device, browser extensions or the person next to you are outside our control. Results may be inaccurate. OwoWrapped is for entertainment and is not financial advice or a credit assessment.</p>
        <p>OwoWrapped is an independent product and is not affiliated with, endorsed or sponsored by any bank, fintech or Spotify.</p>
      </Section>
    </article>
  )
}

function Methodology() {
  return (
    <article>
      <h1 className="mt-6 text-5xl font-extrabold leading-[0.9] tracking-tight sm:text-7xl">How the numbers <span className="font-serif font-normal italic text-lime">are worked out.</span></h1>
      <Section title="Reading statements">
        <ul>
          <li>We look for the transaction table&apos;s header row (Date, Narration/Description, Debit, Credit, Amount, Balance, Reference…). For PDFs we rebuild the table from the position of the text on each page.</li>
          <li>Banks are detected only from the top of the statement, never from narrations. No bank layout is verified yet; every bank uses this generic reader, and you preview the result. If columns aren&apos;t recognised, you map them yourself.</li>
          <li>Dates are read day-first (Nigerian format) unless the column clearly shows month-first. Wrapped narration lines are joined to the transaction above. Opening/closing balance and total rows are ignored. Rows that can&apos;t be classified as money in or out are skipped and counted in a warning — an unsigned amount is never assumed to be money in unless the file uses minus signs/DR for debits or the running balance confirms it. Files listed newest-first are handled.</li>
          <li>Where a running balance is shown, every row is checked: the balance must move by exactly the row&apos;s amount. Any mismatch is reported in the preview.</li>
          <li>Scanned (image-only) PDFs cannot be read — there is no OCR.</li>
        </ul>
      </Section>
      <Section title="Exact money maths">
        <p>Every amount is converted to whole kobo (integers) straight from its text, without floating-point arithmetic, and all totals are integer sums. Different currencies are never added together; transactions in a second currency are counted separately and left out of naira totals. A statement is treated as non-naira only when it says so explicitly (e.g. “Currency: USD” or “Amount (USD)”).</p>
      </Section>
      <Section title="Raw vs adjusted">
        <ul>
          <li><strong>Raw totals</strong>: every unique transaction row on your statements.</li>
          <li><strong>Duplicates</strong> (removed from both): inside one statement, only when a row and its running balance (or reference) repeat exactly, so two real identical purchases are kept. Across two statements, only from the same bank and only when they are clearly the same account — the same account number in both headers, or several identical rows covering most of their overlapping dates (or identical running balances). Statements showing different account numbers are never merged.</li>
          <li><strong>Reversals</strong>: a credit whose narration says reversal/refund is paired with a debit of the same amount in the same statement 0–14 days earlier; both are left out of adjusted totals. Unpaired refunds stay as money in, labelled Refunds &amp; Reversals.</li>
          <li><strong>Failed or pending</strong>: rows whose narration or Status column says failed, declined, cancelled or pending stay in raw totals but are left out of adjusted totals — unless the running balance shows the money actually moved, in which case they stay counted.</li>
          <li><strong>Reversed status</strong>: rows whose Status column says reversed or refunded stay in raw totals and are left out of adjusted totals; a separate reversal credit for the same amount is paired with them and left out too, so the money isn&apos;t counted as income.</li>
          <li><strong>Own-account transfers</strong>: when you add statements from several accounts, a debit in one and a credit of the same amount in another within one day is proposed as an internal transfer. It is “likely” only when the match is unique; uncertain pairs stay counted unless you tick them. Accepted pairs are left out so the money isn&apos;t counted as both spending and income.</li>
          <li><strong>Adjusted totals</strong> = raw minus all of the above. Credits are never assumed to be income and debits are never assumed to be spending beyond this.</li>
        </ul>
      </Section>
      <Section title="Categories & stats">
        <ul>
          <li>Categories come from clear keywords (e.g. “airtime”, “data bundle”, “stamp duty”, “Netflix”, “PiggyVest”). Anything unclear is <strong>Uncategorized</strong>.</li>
          <li>Small transactions: debits under {formatNaira(SMALL_THRESHOLD_MINOR)} that aren&apos;t bank charges (naira statements only).</li>
          <li>Display: big totals are shown in whole units with kobo dropped (not rounded up); short forms like ₦4.2M are rounded for display only. All calculations use exact kobo.</li>
          <li>Subscriptions, bank charges and savings/investment activity are only what can be identified by name.</li>
          <li>Counterparties are read from transfer narrations (“TRF TO …”, “FROM …”). We don&apos;t infer relationships. Names stay on your screen and never go on share cards.</li>
          <li>Coverage is the statement period printed on each statement (when it contains all its transactions), otherwise its first to last transaction date. Gaps between statements are not counted. Months only partly covered are marked partial and left out of month-to-month comparisons.</li>
        </ul>
      </Section>
      <Section title="Money personalities">
        <p>Each personality has one transparent rule; a score of 1 or more means its threshold is met, the highest score wins, and ties go to a fixed order. Lowkey Legend is the fallback.</p>
        <ul>
          <li>Investor — identifiable savings/investment ≥ 10% of adjusted outflow (min. 3 moves).</li>
          <li>Data Minister — ≥ 40 airtime/data buys, or ≥ 15% of debits.</li>
          <li>Soft Life Ambassador — ≥ 3 subscription services, or subscriptions + shopping ≥ 20% of outflow.</li>
          <li>Enjoyment Minister — food &amp; drinks ≥ 15% of outflow, or ≥ 45% of outflow on weekends.</li>
          <li>Chairman — transfers to ≥ 15 different identifiable recipients.</li>
          <li>Transfer General — transfers ≥ 50% of debits (min. 20 debits).</li>
          <li>Odogwu — top 5 debits ≥ 40% of outflow (min. 10 debits).</li>
          <li>Budget Boss — money in &gt; money out in ≥ 75% of at least 3 full months.</li>
          <li>Sapa Strategist — ≥ 75% of debits under ₦5,000 (min. 20 debits).</li>
          <li>Lowkey Legend — fallback; fewer than ~0.6 transactions a day.</li>
        </ul>
        <p>Personalities and roasts are entertainment. They are not financial advice, and say nothing about wealth, creditworthiness or financial health — your statements are only part of your picture.</p>
      </Section>
    </article>
  )
}

const STATUS_TEXT = {
  'default-on': 'on (anonymous page views)',
  'chosen-on': 'on — you turned it on',
  'chosen-off': 'off — you turned it off',
  'browser-signal': 'off — your browser asks not to be tracked',
  'opt-in-region': 'off until you turn it on',
} as const

function ConsentControl() {
  const [status, setStatus] = useState(analyticsStatus)
  const choose = (v: 'granted' | 'denied') => {
    setConsent(v)
    setStatus(analyticsStatus())
  }
  const locked = status.reason === 'browser-signal'
  return (
    <div className="mt-4 flex flex-col gap-3 border-2 border-paper/20 p-4 sm:flex-row sm:items-center sm:justify-between" data-testid="consent-control">
      <p className="text-sm">
        Visit counting: <strong data-testid="consent-status">{STATUS_TEXT[status.reason]}</strong>
      </p>
      {!locked && (
        <div className="flex gap-2">
          <button onClick={() => choose('granted')} aria-pressed={status.on} className={`border-2 px-3 py-1.5 text-sm font-bold ${status.on ? 'border-lime bg-lime text-ink' : 'border-paper/40'}`}>Allow</button>
          <button onClick={() => choose('denied')} aria-pressed={!status.on} className={`border-2 px-3 py-1.5 text-sm font-bold ${!status.on ? 'border-lime bg-lime text-ink' : 'border-paper/40'}`} data-testid="consent-withdraw">Turn off</button>
        </div>
      )}
    </div>
  )
}
