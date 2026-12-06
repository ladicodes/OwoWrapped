import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ChevronLeft, ChevronRight, Pause, Play, Volume2, VolumeX, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { View } from '../App'
import { audio } from '../audio/engine'
import { CHAPTERS, setChapterCurrency } from '../chapters'
import type { Wrapped } from '../lib/wrapped'
import { AudioControls } from './AudioControls'
import { PrivacyNotice } from './PrivacyNotice'
import { ShareStudio } from './ShareStudio'
import { Wordmark } from './Wordmark'

const DURATION = 9000

/**
 * Chapter transitions. Most chapters keep the smooth slide; a few get a signature move.
 * The effect is chosen by the chapter being entered, and the outgoing chapter exits to match.
 * Exits are short so navigation never feels delayed. Reduced motion always gets a plain fade.
 */
type Fx = 'slide' | 'flip' | 'fold' | 'iris' | 'reveal'
const FX: Partial<Record<string, Fx>> = { 'money-don-go': 'flip', 'money-bestie': 'fold', hustle: 'iris', personality: 'reveal', 'final-verdict': 'fold' }
type FxCtx = { fx: Fx; dir: 1 | -1; reduce: boolean }
const EASE = [0.16, 1, 0.3, 1] as const

const stageVariants = {
  enter: ({ fx, dir, reduce }: FxCtx) => {
    if (reduce) return { opacity: 0 }
    switch (fx) {
      case 'flip': // page turn from the spine
        return { opacity: 0, rotateY: 75 * dir, transformOrigin: dir > 0 ? '0% 50%' : '100% 50%' }
      case 'fold': // unfolds downward like a printed receipt
        return { opacity: 0, rotateX: -80, transformOrigin: '50% 0%' }
      case 'iris':
        return { opacity: 0, scale: 1.04 }
      case 'reveal': // the face-down card turns over
        return { opacity: 0, rotateY: -110, scale: 0.86, transformOrigin: '50% 50%' }
      default:
        return { opacity: 0, x: 40 * dir, scale: 0.98 }
    }
  },
  center: ({ reduce }: FxCtx) => ({
    opacity: 1, x: 0, scale: 1, rotateX: 0, rotateY: 0, rotate: 0, skewX: 0, borderRadius: '0%',
    transition: { duration: reduce ? 0.15 : 0.55, ease: EASE },
  }),
  exit: ({ fx, dir, reduce }: FxCtx) => {
    const t = { duration: reduce ? 0.12 : 0.22, ease: [0.4, 0, 1, 1] as const }
    if (reduce) return { opacity: 0, transition: t }
    switch (fx) {
      case 'flip':
        return { opacity: 0, rotateY: -60 * dir, transformOrigin: dir > 0 ? '100% 50%' : '0% 50%', transition: t }
      case 'fold':
        return { opacity: 0, rotateX: 55, transformOrigin: '50% 100%', transition: t }
      case 'iris':
        return { opacity: 0, scale: 0.95, transition: t }
      case 'reveal': // crumple the outgoing page away before the big reveal
        return { opacity: 0, scale: 0.3, rotate: -16 * dir, skewX: 12, borderRadius: '45%', transition: { ...t, duration: 0.3 } }
      default:
        return { opacity: 0, x: -40 * dir, scale: 0.98, transition: t }
    }
  },
}

export default function Story({ data, onReset, onNavigate, resumeAt = null, onPosition }: { data: Wrapped; onReset: () => void; onNavigate: (v: View) => void; resumeAt?: number | null; onPosition?: (i: number) => void }) {
  const [started, setStarted] = useState(resumeAt !== null)
  const [index, setIndex] = useState(resumeAt ?? 0)
  const [dir, setDir] = useState<1 | -1>(1)
  const [paused, setPaused] = useState(false)
  const [holding, setHolding] = useState(false)
  const [progress, setProgress] = useState(0)
  const [sharing, setSharing] = useState(false)
  const reduce = useReducedMotion()
  const chapters = CHAPTERS
  setChapterCurrency(data.stats.currency)
  const chapter = chapters[index]
  const last = index === chapters.length - 1
  const elapsed = useRef(0)

  const goto = useCallback(
    (n: number) => {
      const next = Math.max(0, Math.min(chapters.length - 1, n))
      if (next === index) return
      elapsed.current = 0
      setProgress(0)
      setDir(next > index ? 1 : -1)
      setIndex(next)
      if (chapters[next].id === 'personality') audio.personality()
      else audio.transition()
    },
    [index, chapters],
  )

  // Auto-advance timer (paused by the user, by holding, by sharing, or on the last chapter).
  const stopped = !started || paused || holding || sharing || last
  useEffect(() => {
    if (stopped) return
    let raf = 0
    let prev = performance.now()
    const tick = (now: number) => {
      elapsed.current += now - prev
      prev = now
      const p = Math.min(1, elapsed.current / (chapter.duration ?? DURATION))
      setProgress(p)
      if (p >= 1) goto(index + 1)
      else raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [stopped, index, goto, chapter.duration])

  useEffect(() => {
    if (started) onPosition?.(index)
  }, [started, index, onPosition])

  // Resuming after an info page: bring the music back only if the user had it on.
  useEffect(() => {
    if (resumeAt !== null && audio.enabled && !audio.muted) audio.startLoop()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (last && started && resumeAt === null) audio.celebrate()
  }, [last, started, resumeAt])

  // Music belongs to the story: stop it when the story unmounts (e.g. opening the
  // methodology page) and suspend it while the tab is hidden.
  useEffect(() => {
    const onVis = () => audio.setHidden(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      audio.stopLoop()
    }
  }, [])

  useEffect(() => {
    if (!started) return
    const onKey = (e: KeyboardEvent) => {
      if (sharing) return
      const tag = (e.target as HTMLElement)?.tagName
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return
      if (e.key === 'ArrowRight') goto(index + 1)
      else if (e.key === 'ArrowLeft') goto(index - 1)
      else if (e.key === ' ' || e.key === 'k') {
        e.preventDefault()
        setPaused((p) => !p)
      } else if (e.key === 'm') audio.enabled ? audio.setMuted(!audio.muted) : (audio.enable(), audio.startLoop())
      else if (e.key === 'Escape') setPaused(true)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [started, index, goto, sharing])

  // Swipe / tap navigation.
  const down = useRef<{ x: number; y: number; t: number } | null>(null)
  const onPointerDown = (e: React.PointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY, t: performance.now() }
    setHolding(true)
  }
  const onPointerUp = (e: React.PointerEvent) => {
    setHolding(false)
    const d = down.current
    down.current = null
    if (!d) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    const dt = performance.now() - d.t
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return goto(index + (dx < 0 ? 1 : -1))
    if (Math.abs(dx) < 10 && Math.abs(dy) < 10 && dt < 350) {
      const target = e.target as HTMLElement
      if (target.closest('button,a,input,label,select,[data-interactive]')) return
      const w = (e.currentTarget as HTMLElement).clientWidth
      goto(index + (e.clientX < w * 0.3 ? -1 : 1))
    }
  }

  if (!started) {
    return (
      <div className="grain relative flex min-h-dvh flex-col justify-between overflow-hidden bg-lime px-6 py-6 text-ink">
        <div className="flex items-center justify-between">
          <Wordmark tone="ink" className="text-2xl" />
          <button onClick={onReset} data-testid="exit" className="flex items-center gap-1 text-sm font-bold"><X className="h-4 w-4" aria-hidden />Exit</button>
        </div>
        <div>
          {data.isDemo && <p className="mb-4 inline-block bg-ink px-2 py-1 font-mono text-xs uppercase tracking-widest text-lime">Fictional demo data</p>}
          <h1 className="display-xl">Your 2026<br /><span className="font-serif font-normal italic">money story</span><br />is ready.</h1>
          <p className="mt-6 max-w-md text-lg font-semibold">Nine chapters. Tap right for next, left for back, hold to pause. Sound makes it better.</p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <button
              data-testid="start-sound"
              className="flex items-center justify-center gap-2 bg-ink px-7 py-4 text-lg font-extrabold text-lime"
              onClick={() => {
                audio.enable()
                audio.startLoop()
                audio.transition()
                setStarted(true)
              }}
            >
              <Volume2 className="h-5 w-5" aria-hidden /> Play with sound
            </button>
            <button data-testid="start-muted" className="flex items-center justify-center gap-2 border-2 border-ink px-7 py-4 text-lg font-bold" onClick={() => setStarted(true)}>
              <VolumeX className="h-5 w-5" aria-hidden /> Play muted
            </button>
          </div>
        </div>
        <PrivacyNotice variant="inverse" className="mt-8" />
      </div>
    )
  }

  const Comp = chapter.Component
  const fx: Fx = FX[chapter.id] ?? 'slide'
  const fxCtx: FxCtx = { fx, dir, reduce: !!reduce }
  return (
    <div className="fixed inset-0 overflow-hidden" style={{ background: chapter.bg(data), color: chapter.fg(data), transition: reduce ? undefined : 'color 0.3s ease' }} data-testid="story" data-chapter={chapter.id}>
      {/* background: cross-fades, or opens as a circle for cinematic chapters */}
      <AnimatePresence initial={false}>
        <motion.div
          key={chapter.id}
          aria-hidden
          className="absolute inset-0"
          style={{ background: chapter.bg(data) }}
          initial={reduce ? { opacity: 1 } : fx === 'iris' || fx === 'reveal' ? { clipPath: 'circle(0% at 50% 50%)', zIndex: 1 } : { opacity: 0, zIndex: 1 }}
          animate={{ clipPath: 'circle(150% at 50% 50%)', opacity: 1, zIndex: 1, transition: { duration: reduce ? 0 : fx === 'iris' || fx === 'reveal' ? 0.7 : 0.4, ease: EASE } }}
          exit={{ zIndex: 0, opacity: 0.99, transition: { duration: reduce ? 0 : 0.75 } }} // stays underneath while the next background opens
        />
      </AnimatePresence>
      <div className="grain absolute inset-0 z-[2]" />
      {/* progress */}
      <div className="absolute inset-x-0 top-0 z-30 flex gap-1 px-3 pt-[max(env(safe-area-inset-top),0.75rem)]" aria-hidden>
        {chapters.map((c, i) => (
          <div key={c.id} className="h-1 flex-1 overflow-hidden rounded-full bg-current/25">
            <div className="h-full bg-current" style={{ width: i < index ? '100%' : i === index ? `${(last ? 1 : progress) * 100}%` : '0%' }} />
          </div>
        ))}
      </div>
      {/* top bar */}
      <div className="absolute inset-x-0 top-0 z-30 flex items-center justify-between px-3 pt-[calc(max(env(safe-area-inset-top),0.75rem)+0.75rem)]">
        <p className="font-mono text-[11px] uppercase tracking-[0.2em] opacity-95">
          {String(index + 1).padStart(2, '0')} / {chapters.length} · {chapter.title}
          {data.isDemo && <span className="ml-2 bg-current/15 px-1.5 py-0.5">demo</span>}
        </p>
        <div className="flex items-center gap-2">
          <AudioControls />
          <button aria-label={paused ? 'Play' : 'Pause'} data-testid="pause" onClick={() => setPaused(!paused)} className="grid h-10 w-10 place-items-center rounded-full border border-current/30">
            {paused ? <Play className="h-5 w-5" aria-hidden /> : <Pause className="h-5 w-5" aria-hidden />}
          </button>
          <button aria-label="Exit and clear data" onClick={onReset} className="grid h-10 w-10 place-items-center rounded-full border border-current/30" data-testid="exit">
            <X className="h-5 w-5" aria-hidden />
          </button>
        </div>
      </div>

      {/* stage */}
      <div className="absolute inset-0 z-10 touch-pan-y select-none [perspective:1400px]" onPointerDown={onPointerDown} onPointerUp={onPointerUp} onPointerCancel={() => setHolding(false)} onPointerLeave={() => setHolding(false)}>
        <AnimatePresence mode="wait" custom={fxCtx}>
          <motion.section
            key={chapter.id}
            aria-roledescription="chapter"
            aria-label={chapter.title}
            custom={fxCtx}
            variants={stageVariants}
            initial="enter"
            animate="center"
            exit="exit"
            className="mx-auto flex h-full max-w-3xl flex-col overflow-y-auto px-5 pb-28 pt-24 sm:px-10"
          >
            <Comp data={data} onShare={() => setSharing(true)} onReset={onReset} onReplay={() => goto(0)} onNavigate={onNavigate} />
          </motion.section>
        </AnimatePresence>
      </div>

      {/* bottom controls */}
      <div className="absolute inset-x-0 bottom-0 z-30 flex items-center justify-between px-4 pb-[max(env(safe-area-inset-bottom),1rem)]">
        <button aria-label="Previous chapter" data-testid="prev" disabled={index === 0} onClick={() => goto(index - 1)} className="grid h-12 w-12 place-items-center rounded-full border-2 border-current/40 disabled:opacity-30">
          <ChevronLeft className="h-6 w-6" aria-hidden />
        </button>
        <PrivacyNotice variant="compact" className="mx-3 hidden max-w-sm sm:flex" />
        <button aria-label="Next chapter" data-testid="next" disabled={last} onClick={() => goto(index + 1)} className="grid h-12 w-12 place-items-center rounded-full border-2 border-current bg-current/10 disabled:opacity-30">
          <ChevronRight className="h-6 w-6" aria-hidden />
        </button>
      </div>
      <p className="sr-only" aria-live="polite">Chapter {index + 1} of {chapters.length}: {chapter.title}{paused ? ', paused' : ''}</p>

      {sharing && <ShareStudio data={data} onClose={() => setSharing(false)} />}
    </div>
  )
}
