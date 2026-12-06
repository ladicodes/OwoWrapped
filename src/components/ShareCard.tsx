import { forwardRef } from 'react'
import type { ShareContent } from '../lib/share'
import { PersonalityMotif } from './Motifs'
import { Wordmark } from './Wordmark'

export type CardFormat = 'square' | 'story'
export const CARD_SIZE: Record<CardFormat, { w: number; h: number }> = {
  square: { w: 1080, h: 1080 },
  story: { w: 1080, h: 1920 },
}

/** Fixed-pixel card used for both preview (scaled) and PNG export. */
export const ShareCard = forwardRef<HTMLDivElement, { content: ShareContent; format: CardFormat; demo: boolean }>(function ShareCard({ content, format, demo }, ref) {
  const { personality: p, period, stats, amounts } = content
  const { w, h } = CARD_SIZE[format]
  const story = format === 'story'
  const dark = p.fg === '#0A0A0A' || p.fg.startsWith('#0') || p.fg.startsWith('#1')
  return (
    <div ref={ref} style={{ width: w, height: h, background: p.bg, color: p.fg, fontFamily: 'Bricolage Grotesque Variable, sans-serif' }} className="relative flex flex-col overflow-hidden p-[72px]" data-testid="share-card">
      <PersonalityMotif p={p} className={`absolute ${story ? '-right-24 top-[300px] h-[720px] w-[720px]' : '-right-16 top-[120px] h-[520px] w-[520px]'} opacity-90`} />
      <div className="relative flex items-center justify-between">
        <Wordmark tone={dark ? 'ink' : 'paper'} className="text-[64px]" />
        <span className="font-mono text-[26px] uppercase tracking-[0.2em] opacity-80">{period}</span>
      </div>
      <div className={`relative ${story ? 'mt-auto' : 'mt-auto'}`}>
        <p className="font-mono text-[28px] uppercase tracking-[0.25em] opacity-80">My 2026 money personality</p>
        <h1 className={`mt-4 font-extrabold leading-[0.85] tracking-[-0.04em] ${story ? 'text-[190px]' : p.name.length > 12 ? 'text-[118px]' : 'text-[150px]'}`}>{p.name}</h1>
        <p className={`mt-6 font-serif italic leading-tight ${story ? 'text-[64px]' : 'text-[52px]'}`}>{p.line}</p>
        <div className="mt-10 flex flex-wrap gap-4">
          {stats.map((s) => (
            <div key={s.label} className="border-[4px] px-6 py-3" style={{ borderColor: p.fg }}>
              <p className="text-[48px] font-extrabold leading-none">{s.value}</p>
              <p className="mt-1 text-[24px] opacity-80">{s.label}</p>
            </div>
          ))}
        </div>
        {amounts && (
          <div className="mt-8 flex gap-10 border-t-[4px] pt-6" style={{ borderColor: p.fg }}>
            {amounts.map((a) => (
              <div key={a.label}><p className="text-[24px] uppercase tracking-wider opacity-75">{a.label}</p><p className="text-[60px] font-extrabold leading-none">{a.value}</p></div>
            ))}
          </div>
        )}
        <div className="mt-12 flex items-end justify-between text-[24px] opacity-85">
          <span className="font-serif text-[34px] italic">Your money. Your story. Naija style.</span>
          <span className="font-mono">{demo ? 'DEMO DATA' : 'made in-browser'}</span>
        </div>
      </div>
    </div>
  )
})
