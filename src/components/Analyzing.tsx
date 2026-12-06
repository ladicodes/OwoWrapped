import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Rings } from './Motifs'
import { PrivacyNotice } from './PrivacyNotice'

const STEPS = ['Counting every alert', 'Removing duplicates & reversals', 'Matching your own transfers', 'Sorting the small small', 'Consulting the money elders']

export function Analyzing({ onDone, isDemo }: { onDone: () => void; isDemo: boolean }) {
  const reduce = useReducedMotion()
  const [i, setI] = useState(0)
  useEffect(() => {
    const per = reduce ? 150 : 520
    const t = setInterval(() => setI((x) => x + 1), per)
    const done = setTimeout(onDone, per * STEPS.length + 200)
    return () => {
      clearInterval(t)
      clearTimeout(done)
    }
  }, [onDone, reduce])
  return (
    <div className="grain relative flex min-h-dvh flex-col items-center justify-center overflow-hidden bg-ink px-6 text-center text-paper" role="status" aria-live="polite">
      <Rings color="#C6FF3D" className="absolute w-[min(90vw,34rem)] opacity-25" />
      <p className="relative font-mono text-xs uppercase tracking-[0.3em] text-lime">{isDemo ? 'Fictional demo' : 'Processing on your device'}</p>
      <div className="relative mt-6 h-28 sm:h-32">
        {STEPS.map((s, k) => (
          <motion.p
            key={s}
            initial={false}
            animate={{ opacity: k === Math.min(i, STEPS.length - 1) ? 1 : 0, y: k === Math.min(i, STEPS.length - 1) ? 0 : k < i ? -30 : 30 }}
            className="absolute inset-x-0 text-4xl font-extrabold leading-none tracking-tight sm:text-6xl"
          >
            {s}
            <span className="text-lime">…</span>
          </motion.p>
        ))}
      </div>
      <PrivacyNotice variant="compact" className="relative mt-10 max-w-md justify-center text-left" />
    </div>
  )
}
