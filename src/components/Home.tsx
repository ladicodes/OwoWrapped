import { motion, useReducedMotion } from 'motion/react'
import { ArrowRight, ArrowUpRight, FileSpreadsheet, Lock, Play, Sparkles, Upload } from 'lucide-react'
import type { View } from '../App'
import { BANKS } from '../lib/banks'
import { Rings, Zigzag } from './Motifs'
import { PrivacyNotice } from './PrivacyNotice'
import { Wordmark } from './Wordmark'

const FAQ: [string, string][] = [
  ['Do you see my statement?', 'No. Your file is read by code running in your own browser tab. There is no OwoWrapped server that receives it, and nothing is saved. Close or refresh the tab and it is gone.'],
  ['Which banks work?', 'Statements from GTBank, Access, Zenith, FirstBank, UBA, OPay, PalmPay, Kuda, Moniepoint, Sterling / OneBank and others can be tried. We read them with a generic table reader rather than bank-specific templates, and you check a preview of every transaction before anything is analysed. If the columns are not recognised, you can map them yourself.'],
  ['What files can I use?', 'Text-based PDF, CSV and XLSX statements. Scanned or photographed PDFs cannot be read because OwoWrapped does not do OCR. Old .xls files need to be saved as .xlsx or .csv first.'],
  ['My PDF has a password. Is that okay?', 'Yes. Type the password when asked; the PDF is unlocked inside your browser and the password is not stored or sent anywhere.'],
  ['How accurate is it?', 'All maths uses exact kobo-level integers. But statements differ, categories come from keyword rules, and anything unclear stays Uncategorized. Treat it as a fun, honest estimate — read the methodology for the details.'],
  ['Is my money personality a credit score?', 'Not at all. It is entertainment based on patterns in the statements you chose. It says nothing about your wealth, creditworthiness or financial health.'],
  ['What can other people see when I share?', 'Share cards hide amounts by default and never include account numbers, references, names or balances. You can choose to show rounded totals before exporting.'],
]

export function Home({ onStart, onDemo, onNavigate, hasResults, onResume }: { onStart: () => void; onDemo: () => void; onNavigate: (v: View) => void; hasResults: boolean; onResume: () => void }) {
  const reduce = useReducedMotion()
  const rise = (d = 0) => (reduce ? {} : { initial: { opacity: 0, y: 28 }, animate: { opacity: 1, y: 0 }, transition: { delay: d, duration: 0.7, ease: [0.16, 1, 0.3, 1] as const } })

  return (
    <div className="grain relative min-h-dvh overflow-hidden bg-ink text-paper">
      {/* NAV */}
      <header className="relative z-20 mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <a href="/" aria-label="OwoWrapped home" onClick={(e) => { e.preventDefault(); onNavigate('home') }}>
          <Wordmark className="text-2xl sm:text-3xl" />
        </a>
        <nav className="flex items-center gap-4 text-sm font-semibold sm:gap-6">
          <button onClick={() => onNavigate('privacy')} className="underline-offset-4 hover:underline">Privacy</button>
          <button onClick={() => onNavigate('methodology')} className="hidden underline-offset-4 hover:underline sm:inline">How it works</button>
          {hasResults ? (
            <button onClick={onResume} className="border border-lime px-3 py-1.5 text-lime">My story</button>
          ) : (
            <button onClick={onDemo} className="border border-paper/40 px-3 py-1.5 hover:border-lime hover:text-lime">Demo</button>
          )}
        </nav>
      </header>

      {/* HERO */}
      <section className="relative isolate z-10 mx-auto max-w-7xl px-5 pb-16 pt-6 sm:px-8 sm:pt-12">
        <Rings color="#C8E26B" className="pointer-events-none absolute -z-10 -right-40 -top-10 w-[34rem] opacity-[0.13] sm:-right-24 sm:w-[46rem] sm:opacity-20" />
        <motion.p {...rise(0)} className="font-mono text-xs uppercase tracking-[0.25em] text-lime">2026 Money Wrapped · Naija edition</motion.p>
        <h1 className="display-xl mt-5 max-w-5xl">
          <motion.span {...rise(0.05)} className="block">Money came.</motion.span>
          <motion.span {...rise(0.15)} className="block">Money went.</motion.span>
          <motion.span {...rise(0.25)} className="block font-serif font-normal italic tracking-[-0.02em] text-lime">Where did it go?</motion.span>
        </h1>
        <motion.p {...rise(0.35)} className="mt-7 max-w-xl text-lg leading-relaxed text-paper/80 sm:text-xl">
          365 days of transfers, enjoyment, hustle and small small expenses. Discover your 2026 money story.
        </motion.p>
        <motion.div {...rise(0.45)} className="mt-9 flex flex-col gap-3 sm:flex-row">
          <button data-testid="cta-unwrap" onClick={onStart} className="group flex items-center justify-center gap-3 bg-lime px-7 py-4 text-lg font-extrabold text-ink shadow-[5px_5px_0_#F3EEE3] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 active:shadow-none">
            Unwrap my money <ArrowRight className="h-5 w-5 transition-transform group-hover:translate-x-1" aria-hidden />
          </button>
          <button data-testid="cta-demo" onClick={onDemo} className="flex items-center justify-center gap-3 border-2 border-paper/70 px-7 py-4 text-lg font-bold hover:border-lime hover:text-lime">
            <Play className="h-5 w-5" aria-hidden /> Try a demo
          </button>
        </motion.div>
        <motion.div {...rise(0.55)} className="mt-8 max-w-2xl">
          <PrivacyNotice />
        </motion.div>
      </section>

      {/* TICKER */}
      <div className="relative z-10 -rotate-1 overflow-hidden border-y-2 border-ink bg-lime py-3 text-ink" aria-hidden>
        <div className="marquee flex w-max gap-8 whitespace-nowrap font-display text-2xl font-extrabold uppercase tracking-tight sm:text-3xl">
          {Array.from({ length: 2 }).map((_, k) => (
            <span key={k} className="flex gap-8">
              {['Alert season', 'Money don go', 'Small small', 'Transfer general', 'Data minister', 'Owambe weekends', 'The hustle', 'Soft life', 'Sapa strategy', 'Final verdict'].map((w) => (
                <span key={w} className="flex items-center gap-8">{w}<span className="font-serif italic">✦</span></span>
              ))}
            </span>
          ))}
        </div>
      </div>

      {/* HOW */}
      <section className="relative z-10 mx-auto max-w-7xl px-5 py-20 sm:px-8" aria-labelledby="how">
        <h2 id="how" className="max-w-3xl text-4xl font-extrabold leading-[0.95] tracking-tight sm:text-6xl">Three steps. <span className="font-serif font-normal italic text-lime">Zero wahala.</span></h2>
        <ol className="mt-12 grid gap-px bg-paper/15 sm:grid-cols-3">
          {[
            { n: '01', icon: FileSpreadsheet, t: 'Download your statement', d: 'From your bank or fintech app — PDF, CSV or XLSX. A full year tells the best story.' },
            { n: '02', icon: Upload, t: 'Drop it in. It stays here.', d: 'Your browser reads it on your device. Preview every transaction before anything is analysed.' },
            { n: '03', icon: Sparkles, t: 'Unwrap & share', d: 'Nine chapters, your money personality, and a privacy-safe card for the group chat.' },
          ].map((s) => (
            <li key={s.n} className="bg-ink p-6 sm:p-8">
              <div className="flex items-center justify-between">
                <span className="font-mono text-5xl font-bold text-lime">{s.n}</span>
                <s.icon className="h-7 w-7 text-paper/60" aria-hidden />
              </div>
              <h3 className="mt-8 text-2xl font-bold">{s.t}</h3>
              <p className="mt-2 text-paper/70">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* BANKS */}
      <section className="relative z-10 border-t border-paper/15 bg-paper text-ink" aria-labelledby="banks">
        <div className="mx-auto max-w-7xl px-5 py-20 sm:px-8">
          <div className="flex flex-col justify-between gap-6 sm:flex-row sm:items-end">
            <h2 id="banks" className="text-4xl font-extrabold leading-[0.95] tracking-tight sm:text-6xl">Your bank? <span className="font-serif font-normal italic">Probably.</span></h2>
            <p className="max-w-md text-sm leading-relaxed text-ink/70">
              We read text-based PDF, CSV and XLSX statements with a generic table reader. No bank layout is officially verified yet — so you always check a preview, and can map columns yourself if needed.
            </p>
          </div>
          <ul className="mt-10 grid grid-cols-2 border-l-2 border-t-2 border-ink sm:grid-cols-3 lg:grid-cols-4">
            {BANKS.map((b) => (
              <li key={b.id} className="flex items-center justify-between gap-2 border-b-2 border-r-2 border-ink p-4 sm:p-5">
                <span className="flex items-center gap-3">
                  <span className="h-3 w-3 rounded-full" style={{ background: b.id === 'other' ? '#0A0A0A' : b.tone }} aria-hidden />
                  <span className="text-lg font-bold leading-tight sm:text-xl">{b.name}</span>
                </span>
                <span className="hidden font-mono text-[10px] uppercase tracking-wider text-ink/60 sm:block">Generic import</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* PERSONALITY TEASER: outcomes stay secret until the story reveals them */}
      <section className="relative z-10 py-20" aria-labelledby="personas">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-2">
          <div>
            <p className="font-mono text-xs uppercase tracking-[0.25em] text-lime">Ten money personalities</p>
            <h2 id="personas" className="mt-3 max-w-xl text-4xl font-extrabold leading-[0.95] tracking-tight sm:text-6xl">
              One of them <span className="font-serif font-normal italic text-lime">is you.</span>
            </h2>
            <p className="mt-5 max-w-md text-lg leading-relaxed text-paper/75">
              No spoilers. Your statement decides which one you get, and it&apos;s revealed at the end of your story, with the exact reason why and a card made for the group chat.
            </p>
            <p className="mt-4 max-w-md text-sm text-paper/60">For fun. Not financial advice, and never a judgement of wealth or creditworthiness.</p>
          </div>
          <div className="relative mx-auto h-80 w-full max-w-md" aria-hidden>
            {[-14, -7, 0, 7, 14].map((deg, i) => (
              <div
                key={deg}
                className="absolute left-1/2 top-1/2 flex h-64 w-44 flex-col justify-between border border-paper/15 bg-ink-2 p-4 shadow-[0_20px_40px_-20px_rgba(0,0,0,0.8)]"
                style={{ transform: `translate(-50%, -50%) translateX(${(i - 2) * 38}px) rotate(${deg}deg)`, zIndex: i === 2 ? 5 : 5 - Math.abs(i - 2) }}
              >
                <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-paper/40">Owo · ??/10</span>
                <span className={`self-center font-serif text-8xl italic leading-none ${i === 2 ? 'text-lime' : 'text-paper/15'}`}>?</span>
                <span className="h-2 w-16 bg-paper/10" />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* PRIVACY */}
      <section className="relative z-10 bg-forest" aria-labelledby="privacy-h">
        <Zigzag color="#C8E26B" className="h-6 w-full opacity-60" />
        <div className="mx-auto grid max-w-7xl gap-10 px-5 py-20 sm:px-8 lg:grid-cols-2">
          <div>
            <Lock className="h-10 w-10 text-lime" aria-hidden />
            <h2 id="privacy-h" className="mt-6 text-4xl font-extrabold leading-[0.95] tracking-tight sm:text-6xl">Your statement never leaves <span className="font-serif font-normal italic text-lime">your browser.</span></h2>
          </div>
          <div className="space-y-5 text-lg text-paper/85">
            <PrivacyNotice />
            <ul className="space-y-3 text-base">
              <li>— No backend, no database, no accounts. Nothing to hack because nothing is kept.</li>
              <li>— Files are read in memory and cleared when you start over or refresh.</li>
              <li>— We never ask for bank logins or connect to your bank.</li>
              <li>— Anonymous, cookieless page counts for public pages only. Never on your statement or results, and you can turn it off.</li>
            </ul>
            <button onClick={() => onNavigate('privacy')} className="inline-flex items-center gap-2 font-bold text-lime underline underline-offset-4">Read the full privacy page <ArrowUpRight className="h-4 w-4" aria-hidden /></button>
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="relative z-10 mx-auto max-w-4xl px-5 py-20 sm:px-8" aria-labelledby="faq">
        <h2 id="faq" className="text-4xl font-extrabold tracking-tight sm:text-5xl">Questions</h2>
        <div className="mt-8 divide-y divide-paper/15 border-y border-paper/15">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group py-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold">
                {q}
                <span className="font-mono text-2xl text-lime transition-transform group-open:rotate-45" aria-hidden>+</span>
              </summary>
              <p className="mt-3 max-w-3xl leading-relaxed text-paper/75">{a}</p>
            </details>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-3 sm:flex-row">
          <button onClick={onStart} className="flex items-center justify-center gap-3 bg-lime px-7 py-4 text-lg font-extrabold text-ink">Unwrap my money <ArrowRight className="h-5 w-5" aria-hidden /></button>
          <button onClick={onDemo} className="border-2 border-paper/70 px-7 py-4 text-lg font-bold">Try a demo</button>
        </div>
      </section>

      <Footer onNavigate={onNavigate} />
    </div>
  )
}

export function Footer({ onNavigate }: { onNavigate: (v: View) => void }) {
  return (
    <footer className="relative z-10 border-t border-paper/15 bg-ink px-5 py-12 text-paper sm:px-8">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 sm:flex-row sm:justify-between">
        <div>
          <Wordmark className="text-3xl" />
          <p className="mt-2 font-serif text-xl italic text-paper/80">Your money. Your story. Naija style.</p>
        </div>
        <div className="max-w-md space-y-3 text-sm text-paper/60">
          <p>
            OwoWrapped is an independent product. It is not affiliated with, endorsed by or sponsored by any bank, fintech or Spotify. Bank names are used only to describe statement compatibility.
          </p>
          <p>For entertainment. Not financial advice, not a credit assessment, and not guaranteed to be accurate.</p>
          <div className="flex gap-5 font-semibold text-paper">
            <button onClick={() => onNavigate('privacy')} className="underline underline-offset-4">Privacy</button>
            <button onClick={() => onNavigate('methodology')} className="underline underline-offset-4">Methodology</button>
          </div>
        </div>
      </div>
    </footer>
  )
}
