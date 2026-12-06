import { motion, useReducedMotion } from 'motion/react'
import { BookOpen, Eye, EyeOff, Flame, RotateCcw, Share2, Trash2 } from 'lucide-react'
import { useEffect, useState, type ComponentType } from 'react'
import type { View } from '../App'
import { audio } from '../audio/engine'
import { CountUp } from '../components/CountUp'
import { PersonalityMotif, Rings, Starburst, Zigzag } from '../components/Motifs'
import { PrivacyNotice } from '../components/PrivacyNotice'
import { Wordmark } from '../components/Wordmark'
import { monthLabel, prettyDate, WEEKDAYS } from '../lib/dates'
import { formatCompact, formatCount, formatNaira } from '../lib/money'
import { ROAST_FALLBACK } from '../lib/roast'
import type { Wrapped } from '../lib/wrapped'

export interface ChapterProps {
  data: Wrapped
  onShare: () => void
  onReset: () => void
  onReplay: () => void
  onNavigate: (v: View) => void
}

export interface ChapterDef {
  id: string
  title: string
  bg: (d: Wrapped) => string
  fg: (d: Wrapped) => string
  /** Colour family of the foreground, for controls. */
  tone: 'ink' | 'paper'
  duration?: number
  Component: ComponentType<ChapterProps>
}

// Display currency for the current story (set by Story before rendering). Never mixed.
let displayCurrency = 'NGN'
export function setChapterCurrency(c: string) {
  displayCurrency = c
}
const naira = (n: number) => formatNaira(n, { currency: displayCurrency })
const compact = (n: number) => formatCompact(n, displayCurrency)

function useStagger() {
  const reduce = useReducedMotion()
  return (delay: number) =>
    reduce
      ? {}
      : { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 }, transition: { delay, duration: 0.6, ease: [0.16, 1, 0.3, 1] as const } }
}

function Kicker({ children }: { children: React.ReactNode }) {
  return <p className="font-mono text-xs uppercase tracking-[0.25em] opacity-90">{children}</p>
}

function Note({ children }: { children: React.ReactNode }) {
  return <p className="mt-6 text-xs leading-relaxed opacity-90">{children}</p>
}

/* ---------- 1. The Big Picture ---------- */
function BigPicture({ data }: ChapterProps) {
  const s = data.stats
  const a = useStagger()
  const moved = s.adj.inMinor + s.adj.outMinor
  const excludedTotal = s.excluded.duplicate + s.excluded.failed + s.excluded.reversed + s.excluded.internal
  return (
    <div className="relative flex flex-1 flex-col justify-center-safe">
      <Rings color="#C8E26B" className="pointer-events-none absolute -right-32 -top-10 w-[28rem] opacity-20" />
      <motion.div {...a(0.05)}><Kicker>{s.coverage ? `${prettyDate(s.coverage.start)} — ${prettyDate(s.coverage.end)} · ${s.coverage.days} days` : 'Your statements'}</Kicker></motion.div>
      <motion.h2 {...a(0.15)} className="mt-4 text-3xl font-bold leading-tight sm:text-4xl">This much money <span className="font-serif font-normal italic text-lime">passed through</span> your hands:</motion.h2>
      <motion.p {...a(0.3)} className="mt-3 break-words text-[clamp(3rem,15vw,7.5rem)] font-extrabold leading-[0.9] tracking-[-0.04em] text-lime" data-testid="big-total">
        <CountUp value={moved} format={naira} duration={2} delay={0.3} />
      </motion.p>
      <motion.dl {...a(0.6)} className="mt-8 grid grid-cols-3 border-t-2 border-paper/30 pt-4">
        {[
          ['Money in', s.adj.inMinor],
          ['Money out', s.adj.outMinor],
          ['Net', s.adj.netMinor],
        ].map(([label, v]) => (
          <div key={label as string}>
            <dt className="text-xs uppercase tracking-wider opacity-90">{label}</dt>
            <dd className="tabular mt-1 text-lg font-bold sm:text-2xl">{compact(v as number)}</dd>
          </div>
        ))}
      </motion.dl>
      <motion.p {...a(0.8)} className="mt-6 text-2xl font-bold">
        <CountUp value={s.adj.count} format={formatCount} delay={0.9} sound={false} /> transactions. <span className="font-serif font-normal italic">Plenty movement.</span>
      </motion.p>
      <Note>
        Adjusted totals. Raw statement totals were {naira(s.raw.inMinor)} in and {naira(s.raw.outMinor)} out
        {excludedTotal > 0 && <> — we set aside {s.excluded.duplicate} duplicate, {s.excluded.failed} failed, {s.excluded.reversed} reversed and {s.excluded.internal} own-account transfer rows</>}.
        {s.otherCurrencies.length > 0 && <> {s.otherCurrencies.map((c) => `${c.count} ${c.currency}`).join(', ')} transaction(s) are not converted or included.</>}
      </Note>
      <PrivacyNotice variant="compact" className="mt-4 sm:hidden" />
    </div>
  )
}

/* ---------- 2. Alert Season ---------- */
function AlertSeason({ data }: ChapterProps) {
  const s = data.stats
  const a = useStagger()
  const topMonths = [...s.monthly].filter((m) => m.inMinor > 0).sort((x, y) => y.inMinor - x.inMinor).slice(0, 3)
  const max = Math.max(1, ...s.monthly.map((m) => m.inMinor))
  return (
    <div className="flex flex-1 flex-col justify-center-safe">
      <motion.div {...a(0)}><Kicker>Alert season</Kicker></motion.div>
      <motion.h2 {...a(0.1)} className="mt-3 text-5xl font-extrabold leading-[0.9] tracking-tight sm:text-7xl">
        <CountUp value={s.adj.inCount} format={formatCount} sound={false} /> credit alerts <span className="font-serif font-normal italic">landed.</span>
      </motion.h2>
      <div className="mt-6 space-y-2">
        {topMonths.map((m, i) => (
          <motion.div key={m.month} initial={{ opacity: 0, x: 60 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.4 + i * 0.25, type: 'spring', stiffness: 220, damping: 22 }} onAnimationComplete={() => audio.reveal()} className="flex items-center justify-between rounded-sm bg-paper px-4 py-3 text-ink shadow-[4px_4px_0_#0A0A0A]">
            <span className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center bg-forest font-mono text-xs font-bold text-lime">CR</span><span className="font-bold">{monthLabel(m.month)}</span>{m.partial && <span className="text-xs opacity-90">(partial)</span>}</span>
            <span className="tabular font-extrabold">+{compact(m.inMinor)}</span>
          </motion.div>
        ))}
      </div>
      <motion.p {...a(1.2)} className="mt-6 text-xl font-bold">
        Total in: <span className="text-lime">{naira(s.adj.inMinor)}</span>
      </motion.p>
      {s.biggestIn && (
        <motion.p {...a(1.4)} className="mt-1 opacity-85">Biggest single alert: <strong>{naira(s.biggestIn.amountMinor)}</strong> on {prettyDate(s.biggestIn.date)} ({s.biggestIn.category}).</motion.p>
      )}
      <div className="mt-6 flex h-20 items-end gap-1" aria-hidden>
        {s.monthly.map((m, i) => (
          <motion.div key={m.month} className={`flex-1 ${m.partial ? 'stripe-hatch text-lime' : 'bg-lime'}`} initial={{ height: 0 }} animate={{ height: `${Math.max(3, (m.inMinor / max) * 100)}%` }} transition={{ delay: 1.2 + i * 0.05, duration: 0.6 }} />
        ))}
      </div>
      <Note>Money in excludes reversals of your own debits and transfers between your own uploaded accounts. We don&apos;t label any credit as income unless its narration says so.</Note>
    </div>
  )
}

/* ---------- 3. Money Don Go ---------- */
function MoneyDonGo({ data }: ChapterProps) {
  const s = data.stats
  const a = useStagger()
  const cats = s.categories.slice(0, 6)
  return (
    <div className="flex flex-1 flex-col justify-center-safe">
      <motion.div {...a(0)}><Kicker>Chapter three</Kicker></motion.div>
      <motion.h2 {...a(0.1)} className="mt-2 font-serif text-[clamp(3.5rem,16vw,8rem)] italic leading-[0.85]">Money don go.</motion.h2>
      <motion.p {...a(0.3)} className="mt-4 text-[clamp(2.4rem,11vw,5rem)] font-extrabold leading-none tracking-tight">
        <CountUp value={s.adj.outMinor} format={naira} delay={0.4} />
      </motion.p>
      <motion.p {...a(0.5)} className="mt-1 font-semibold">left your account{s.adj.outCount ? ` across ${formatCount(s.adj.outCount)} debits` : ''}.</motion.p>
      <ul className="mt-6 space-y-2.5">
        {cats.map((c, i) => (
          <motion.li key={c.category} {...a(0.7 + i * 0.12)}>
            <div className="flex justify-between text-sm font-bold"><span>{c.category}</span><span className="tabular">{compact(c.outMinor)} · {Math.round(c.share * 100)}%</span></div>
            <div className="mt-1 h-3 bg-ink/15"><motion.div className="h-full bg-ink" initial={{ width: 0 }} animate={{ width: `${Math.max(1, c.share * 100)}%` }} transition={{ delay: 0.8 + i * 0.12, duration: 0.8 }} /></div>
          </motion.li>
        ))}
      </ul>
      {s.biggestOut && <motion.p {...a(1.6)} className="mt-5 text-sm font-semibold">Biggest single debit: {naira(s.biggestOut.amountMinor)} on {prettyDate(s.biggestOut.date)} ({s.biggestOut.category}).</motion.p>}
      <Note>Categories come from clear keywords in narrations. Anything unclear stays Uncategorized — we don&apos;t guess.</Note>
    </div>
  )
}

/* ---------- 4. Small Small ---------- */
function SmallSmall({ data }: ChapterProps) {
  const s = data.stats
  const a = useStagger()
  const reduce = useReducedMotion()
  const dots = Math.min(s.small.count, 360)
  return (
    <div className="flex flex-1 flex-col justify-center-safe">
      <motion.div {...a(0)}><Kicker>Small small</Kicker></motion.div>
      <motion.h2 {...a(0.1)} className="mt-3 text-5xl font-extrabold leading-[0.9] tracking-tight sm:text-7xl">
        {s.currency === 'NGN' ? <>{formatCount(s.small.count)} little moves under {formatNaira(s.small.threshold)}.</> : <>Small small is counted in naira.</>}
      </motion.h2>
      {s.currency !== 'NGN' && <p className="mt-4 text-lg font-semibold">This statement is in {s.currency}, so we don&apos;t apply the ₦5,000 small-transaction threshold to it.</p>}
      <div className="mt-6 flex flex-wrap gap-[5px]" aria-hidden>
        {Array.from({ length: dots }, (_, i) => (
          <motion.span key={i} className="h-2.5 w-2.5 rounded-full bg-ink" initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * (1.6 / Math.max(dots, 1)), duration: 0.2 }} />
        ))}
      </div>
      {s.small.count > dots && <p className="mt-2 font-mono text-xs opacity-90">showing {dots} of {formatCount(s.small.count)}</p>}
      <motion.p {...a(1.2)} className="mt-6 text-2xl font-bold leading-snug">
        Together they added up to <span className="bg-ink px-2 text-ochre"><CountUp value={s.small.minor} format={naira} delay={1.3} /></span>.
        <span className="block font-serif text-3xl font-normal italic">Small small, e don gather.</span>
      </motion.p>
      <motion.div {...a(1.6)} className="mt-6 grid grid-cols-2 gap-4 border-t-2 border-ink pt-4">
        <div><p className="text-xs uppercase tracking-wider opacity-90">Bank charges & levies</p><p className="tabular text-2xl font-extrabold">{formatCount(s.charges.count)}× · {formatNaira(s.charges.minor, { kobo: s.charges.minor < 100000, currency: displayCurrency })}</p></div>
        <div><p className="text-xs uppercase tracking-wider opacity-90">Typical debit (median)</p><p className="tabular text-2xl font-extrabold">{naira(s.medianOutMinor)}</p></div>
      </motion.div>
      <Note>“Small” means a debit under ₦5,000 that isn&apos;t a bank charge. Charges are identified only by clear words like SMS alert, stamp duty, VAT or transfer fee.</Note>
    </div>
  )
}

/* ---------- 5. Your Money Bestie ---------- */
function MoneyBestie({ data }: ChapterProps) {
  const s = data.stats
  const a = useStagger()
  const [show, setShow] = useState(false)
  const top = s.counterparties[0]
  const mask = (n: string) => (show ? n : n.split(' ').map((w) => w[0] + '•'.repeat(Math.max(2, w.length - 1))).join(' '))
  if (!top) {
    return (
      <div className="flex flex-1 flex-col justify-center-safe">
        <Kicker>Your money bestie</Kicker>
        <h2 className="mt-4 text-5xl font-extrabold leading-[0.9] tracking-tight sm:text-7xl">Your narrations <span className="font-serif font-normal italic">kept their secrets.</span></h2>
        <p className="mt-6 text-lg">We couldn&apos;t find a name that repeated in your transfer descriptions. Mystery bestie it is.</p>
      </div>
    )
  }
  return (
    <div className="flex flex-1 flex-col justify-center-safe">
      <motion.div {...a(0)}><Kicker>Your money bestie</Kicker></motion.div>
      <motion.p {...a(0.1)} className="mt-3 text-xl font-semibold">The name that showed up most in your transfer narrations:</motion.p>
      <motion.h2 {...a(0.3)} className="mt-3 break-words text-[clamp(2.8rem,13vw,6.5rem)] font-extrabold leading-[0.9] tracking-tight" data-testid="bestie-name">{mask(top.name)}</motion.h2>
      <motion.p {...a(0.5)} className="mt-3 font-serif text-3xl italic">{formatCount(top.count)} times{top.outCount && top.inCount ? ` — ${top.outCount} out, ${top.inCount} in` : ''}.</motion.p>
      <button data-interactive onClick={() => setShow(!show)} className="mt-5 inline-flex w-fit items-center gap-2 border-2 border-current px-3 py-1.5 text-sm font-bold" data-testid="reveal-names">
        {show ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />} {show ? 'Hide names' : 'Reveal names (only on this screen)'}
      </button>
      {s.counterparties.length > 1 && (
        <ol className="mt-6 space-y-1 border-t-2 border-current/40 pt-3">
          {s.counterparties.slice(1).map((c, i) => (
            <motion.li key={c.name} {...a(0.7 + i * 0.1)} className="flex justify-between text-lg font-bold"><span>{i + 2}. {mask(c.name)}</span><span className="tabular">{c.count}×</span></motion.li>
          ))}
        </ol>
      )}
      <Note>Read from transfer narrations only. We don&apos;t guess who anyone is to you, and names never appear on share cards.</Note>
    </div>
  )
}

/* ---------- 6. Always Online ---------- */
function AlwaysOnline({ data }: ChapterProps) {
  const s = data.stats
  const a = useStagger()
  const maxW = Math.max(1, ...s.weekdayCounts)
  return (
    <div className="flex flex-1 flex-col justify-center-safe">
      <motion.div {...a(0)}><Kicker>Always online</Kicker></motion.div>
      <div className="mt-3 flex items-end gap-4">
        <motion.h2 {...a(0.1)} className="text-[clamp(4rem,22vw,10rem)] font-extrabold leading-[0.8] tracking-tighter"><CountUp value={s.airtime.count} format={formatCount} /></motion.h2>
        <svg viewBox="0 0 80 60" className="mb-2 h-14 w-20" aria-hidden>
          {[0, 1, 2, 3].map((i) => <motion.rect key={i} x={i * 20} width="14" rx="2" fill="currentColor" initial={{ y: 60, height: 0 }} animate={{ y: 60 - (i + 1) * 15, height: (i + 1) * 15 }} transition={{ delay: 0.4 + i * 0.15 }} />)}
        </svg>
      </div>
      <motion.p {...a(0.3)} className="mt-2 text-2xl font-bold">airtime & data purchases{s.airtime.count ? `, ${naira(s.airtime.minor)} in total` : ''}.</motion.p>
      {s.subscriptions.length > 0 && (
        <motion.div {...a(0.6)} className="mt-6">
          <p className="text-xs uppercase tracking-wider opacity-90">Subscriptions we could identify</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {s.subscriptions.map((x) => <li key={x.name} className="bg-ink px-3 py-1.5 text-sm font-bold text-teal">{x.name} · {x.months} mo · {compact(x.minor)}</li>)}
          </ul>
        </motion.div>
      )}
      <motion.div {...a(0.9)} className="mt-6 grid grid-cols-2 gap-4 border-t-2 border-ink pt-4">
        <div><p className="text-xs uppercase tracking-wider opacity-90">Active days</p><p className="tabular text-2xl font-extrabold">{formatCount(s.activeDays)}{s.coverage ? ` / ${s.coverage.days}` : ''}</p></div>
        <div><p className="text-xs uppercase tracking-wider opacity-90">Longest streak</p><p className="tabular text-2xl font-extrabold">{s.longestStreak ? `${s.longestStreak.days} days` : '—'}</p></div>
      </motion.div>
      <motion.div {...a(1.1)} className="mt-6">
        <p className="text-xs uppercase tracking-wider opacity-90">Your money&apos;s favourite day: <strong>{WEEKDAYS[s.busiestWeekday]}</strong></p>
        <div className="mt-2 flex h-16 items-end gap-1.5">
          {s.weekdayCounts.map((c, i) => (
            <div key={i} className="flex flex-1 flex-col items-center gap-1">
              <motion.div className={`w-full ${i === s.busiestWeekday ? 'bg-ink' : 'bg-ink/35'}`} initial={{ height: 0 }} animate={{ height: `${(c / maxW) * 48}px` }} transition={{ delay: 1.2 + i * 0.06 }} />
              <span className="font-mono text-[10px]">{WEEKDAYS[i].slice(0, 2)}</span>
            </div>
          ))}
        </div>
      </motion.div>
      {s.busiestDay && <Note>Busiest single day: {prettyDate(s.busiestDay.date)} with {s.busiestDay.count} transactions.</Note>}
    </div>
  )
}

/* ---------- 7. The Hustle ---------- */
function Hustle({ data }: ChapterProps) {
  const s = data.stats
  const a = useStagger()
  const max = Math.max(1, ...s.monthly.flatMap((m) => [m.inMinor, m.outMinor]))
  const best = [...s.monthly].filter((m) => !m.partial).sort((x, y) => y.inMinor - x.inMinor)[0] ?? [...s.monthly].sort((x, y) => y.inMinor - x.inMinor)[0]
  const H = 150
  return (
    <div className="flex flex-1 flex-col justify-center-safe">
      <motion.div {...a(0)}><Kicker>The hustle</Kicker></motion.div>
      <motion.h2 {...a(0.1)} className="mt-3 text-5xl font-extrabold leading-[0.9] tracking-tight sm:text-7xl">Month by month, <span className="font-serif font-normal italic text-lime">you showed up.</span></motion.h2>
      <motion.div {...a(0.3)} className="mt-6" role="img" aria-label="Monthly money in versus money out chart">
        <svg viewBox={`0 0 ${s.monthly.length * 30} ${H + 18}`} className="h-48 w-full" preserveAspectRatio="none">
          <defs>
            <pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="2" height="5" fill="#C8E26B" /></pattern>
          </defs>
          {s.monthly.map((m, i) => {
            const hi = (m.inMinor / max) * H
            const ho = (m.outMinor / max) * H
            return (
              <g key={m.month}>
                <motion.rect x={i * 30 + 3} width="11" fill={m.partial ? 'url(#hatch)' : '#C8E26B'} initial={{ y: H, height: 0 }} animate={{ y: H - hi, height: hi }} transition={{ delay: 0.4 + i * 0.06, duration: 0.6 }} />
                <motion.rect x={i * 30 + 15} width="11" fill="#F3EEE3" opacity={m.partial ? 0.45 : 0.9} initial={{ y: H, height: 0 }} animate={{ y: H - ho, height: ho }} transition={{ delay: 0.45 + i * 0.06, duration: 0.6 }} />
                <text x={i * 30 + 15} y={H + 14} textAnchor="middle" fontSize="9" fill="currentColor" opacity="0.7" fontFamily="JetBrains Mono Variable, monospace">{monthLabel(m.month, true)}</text>
              </g>
            )
          })}
        </svg>
        <div className="mt-2 flex gap-4 text-xs"><span className="flex items-center gap-1"><span className="h-3 w-3 bg-lime" />In</span><span className="flex items-center gap-1"><span className="h-3 w-3 bg-paper" />Out</span><span className="flex items-center gap-1"><span className="stripe-hatch h-3 w-3 text-lime" />Partial month</span></div>
      </motion.div>
      <motion.div {...a(0.9)} className="mt-6 grid grid-cols-2 gap-4 border-t-2 border-paper/30 pt-4">
        {best && <div><p className="text-xs uppercase tracking-wider opacity-90">Strongest inflow month</p><p className="text-2xl font-extrabold">{monthLabel(best.month)}</p><p className="tabular text-sm opacity-90">{compact(best.inMinor)} in</p></div>}
        <div><p className="text-xs uppercase tracking-wider opacity-90">Months in the green</p><p className="text-2xl font-extrabold">{s.fullMonthsInAboveOut.of ? `${s.fullMonthsInAboveOut.months} of ${s.fullMonthsInAboveOut.of}` : 'n/a'}</p><p className="text-sm opacity-90">full months only</p></div>
      </motion.div>
      <motion.p {...a(1.1)} className="mt-5 text-lg">
        {s.savings.outCount > 0
          ? <>You made <strong className="text-lime">{formatCount(s.savings.outCount)}</strong> moves to identifiable savings or investment platforms, totalling <strong className="text-lime">{naira(s.savings.outMinor)}</strong>.</>
          : <>No savings or investment platforms showed up by name — that doesn&apos;t mean you don&apos;t save; we only see these statements.</>}
      </motion.p>
      <Note>Partial months (where your statements start or end mid-month) are hatched and left out of month comparisons.</Note>
    </div>
  )
}

/* ---------- 8. Personality ---------- */
function PersonalityReveal({ data }: ChapterProps) {
  const { personality: p, reasons, stats } = data.persona
  const reduce = useReducedMotion()
  const [revealed, setRevealed] = useState(!!reduce)
  useEffect(() => {
    if (reduce) return
    const t = setTimeout(() => setRevealed(true), 1100)
    return () => clearTimeout(t)
  }, [reduce])
  return (
    <div className="relative flex flex-1 flex-col justify-center-safe">
      <p className="font-mono text-xs uppercase tracking-[0.25em] opacity-90">Your money personality is…</p>
      {!revealed ? (
        <motion.div className="mt-10 h-40 w-40" animate={{ rotate: 360, scale: [1, 1.15, 1] }} transition={{ duration: 1.1, ease: 'easeInOut' }}>
          <Starburst color={p.accent} className="h-full w-full" />
        </motion.div>
      ) : (
        <>
          <motion.div initial={reduce ? false : { scale: 0.4, rotate: -20, opacity: 0 }} animate={{ scale: 1, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 160, damping: 14 }} className="mt-4 h-36 w-36 sm:h-44 sm:w-44">
            <PersonalityMotif p={p} className="h-full w-full" />
          </motion.div>
          <motion.h2 initial={reduce ? false : { y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.15, duration: 0.6 }} className="mt-4 text-[clamp(3.2rem,15vw,8rem)] font-extrabold leading-[0.85] tracking-[-0.04em]" data-testid="personality-name">
            {p.name}
          </motion.h2>
          <motion.p initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }} className="mt-3 font-serif text-3xl italic leading-tight">{p.line}</motion.p>
          <motion.p initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.6 }} className="mt-4 max-w-xl text-lg font-medium">{p.description}</motion.p>
          <motion.div initial={reduce ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9 }} className="mt-6 border-t-2 border-current/40 pt-4">
            <p className="text-xs font-bold uppercase tracking-wider">Why you got this</p>
            <ul className="mt-1 space-y-1">{reasons.map((r) => <li key={r}>{r}</li>)}</ul>
            <div className="mt-4 flex flex-wrap gap-2">
              {stats.map((x) => <span key={x.label} className="border-2 border-current px-3 py-1 text-sm font-bold">{x.value} <span className="font-normal opacity-90">{x.label}</span></span>)}
            </div>
          </motion.div>
          <p className="mt-6 text-xs opacity-90">Entertainment only — not financial advice, and not a judgement of wealth or creditworthiness.</p>
        </>
      )}
    </div>
  )
}

/* ---------- 9. Final Verdict ---------- */
function FinalVerdict({ data, onShare, onReset, onReplay, onNavigate }: ChapterProps) {
  const s = data.stats
  const [roast, setRoast] = useState(false)
  const topCat = s.categories.find((c) => c.category !== 'Uncategorized' && c.category !== 'Transfers') ?? s.categories[0]
  const rows: [string, string][] = [
    ['Period', s.coverage ? `${prettyDate(s.coverage.start)} – ${prettyDate(s.coverage.end)}` : '—'],
    ['Transactions', formatCount(s.adj.count)],
    ['Money in', naira(s.adj.inMinor)],
    ['Money out', naira(s.adj.outMinor)],
    ['Busiest month', s.busiestMonth ? monthLabel(s.busiestMonth.month) : '—'],
    ['Top named category', topCat ? topCat.category : '—'],
    ['Data & airtime buys', formatCount(s.airtime.count)],
    ['Personality', data.persona.personality.name],
  ]
  return (
    <div className="flex flex-1 flex-col justify-center-safe">
      <p className="font-mono text-xs uppercase tracking-[0.25em] opacity-90">Final verdict</p>
      <div className="relative mt-4 bg-white/60 p-5 font-mono text-sm shadow-[6px_6px_0_#0A0A0A] sm:p-7">
        <Zigzag color="#0A0A0A" className="absolute inset-x-0 -top-3 h-3 w-full opacity-20" />
        <div className="flex items-center justify-between"><Wordmark tone="ink" className="font-display text-xl" /><span className="text-xs">RECEIPT · 2026</span></div>
        <div className="my-3 border-t-2 border-dashed border-ink/40" />
        <dl className="space-y-1.5">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4"><dt className="opacity-90">{k}</dt><dd className="tabular text-right font-bold">{v}</dd></div>
          ))}
        </dl>
        <div className="my-3 border-t-2 border-dashed border-ink/40" />
        <p className="text-center text-xs">Thank you for banking with yourself. Come again in 2027.</p>
      </div>

      <div className="mt-6">
        <button data-interactive data-testid="roast-toggle" onClick={() => { setRoast(!roast); if (!roast) audio.reveal() }} className="inline-flex items-center gap-2 bg-coral px-4 py-2.5 font-extrabold text-ink">
          <Flame className="h-5 w-5" aria-hidden /> {roast ? 'Okay, that’s enough' : 'Roast my spending'}
        </button>
        {roast && (
          <ul className="mt-4 space-y-3" data-testid="roast-lines">
            {(data.roast.length ? data.roast : [ROAST_FALLBACK]).map((l, i) => (
              <motion.li key={l} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.15 }} className="border-l-4 border-coral pl-3 text-lg font-semibold leading-snug">{l}</motion.li>
            ))}
            <li className="text-xs opacity-90">All in good fun, based only on counts from your statements.</li>
          </ul>
        )}
      </div>

      <div className="mt-8 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <button data-interactive data-testid="open-share" onClick={onShare} className="col-span-2 flex items-center justify-center gap-2 bg-ink px-4 py-3.5 font-extrabold text-lime sm:col-span-1"><Share2 className="h-5 w-5" aria-hidden />Share card</button>
        <button data-interactive onClick={onReplay} className="flex items-center justify-center gap-2 border-2 border-ink px-3 py-3 font-bold"><RotateCcw className="h-4 w-4" aria-hidden />Replay</button>
        <button data-interactive onClick={() => onNavigate('methodology')} className="flex items-center justify-center gap-2 border-2 border-ink px-3 py-3 font-bold"><BookOpen className="h-4 w-4" aria-hidden />Method</button>
        <button data-interactive data-testid="start-over" onClick={onReset} className="col-span-2 flex items-center justify-center gap-2 border-2 border-ink px-3 py-3 font-bold sm:col-span-1"><Trash2 className="h-4 w-4" aria-hidden />Start over & clear</button>
      </div>
      <PrivacyNotice variant="inverse" className="mt-6" />
    </div>
  )
}

export const CHAPTERS: ChapterDef[] = [
  { id: 'big-picture', title: 'The Big Picture', bg: () => '#0A0A0A', fg: () => '#F3EEE3', tone: 'paper', Component: BigPicture },
  { id: 'alert-season', title: 'Alert Season', bg: () => '#173A2F', fg: () => '#F3EEE3', tone: 'paper', Component: AlertSeason },
  { id: 'money-don-go', title: 'Money Don Go', bg: () => '#D9643F', fg: () => '#0A0A0A', tone: 'ink', Component: MoneyDonGo },
  { id: 'small-small', title: 'Small Small', bg: () => '#E2B04A', fg: () => '#0A0A0A', tone: 'ink', Component: SmallSmall },
  { id: 'money-bestie', title: 'Your Money Bestie', bg: () => '#DCA2AE', fg: () => '#1A0710', tone: 'ink', Component: MoneyBestie },
  { id: 'always-online', title: 'Always Online', bg: () => '#86B9AA', fg: () => '#04211F', tone: 'ink', Component: AlwaysOnline },
  { id: 'hustle', title: 'The Hustle', bg: () => '#1F2B47', fg: () => '#F3EEE3', tone: 'paper', Component: Hustle },
  {
    id: 'personality',
    title: 'Your Money Personality',
    bg: (d) => d.persona.personality.bg,
    fg: (d) => d.persona.personality.fg,
    tone: 'ink',
    duration: 12000,
    Component: PersonalityReveal,
  },
  { id: 'final-verdict', title: 'Final Verdict', bg: () => '#F3EEE3', fg: () => '#0A0A0A', tone: 'ink', Component: FinalVerdict },
]
