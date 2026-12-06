import { animate, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { audio } from '../audio/engine'

/** Animated number. `format` turns the current integer into display text. */
export function CountUp({ value, format, duration = 1.4, delay = 0, sound = true, className = '' }: { value: number; format: (n: number) => string; duration?: number; delay?: number; sound?: boolean; className?: string }) {
  const reduce = useReducedMotion()
  const [display, setDisplay] = useState(reduce ? value : 0)
  const started = useRef(false)
  useEffect(() => {
    if (reduce) {
      setDisplay(value)
      return
    }
    started.current = false
    const controls = animate(0, value, {
      duration,
      delay,
      ease: [0.16, 1, 0.3, 1],
      onUpdate: (v) => {
        setDisplay(Math.round(v))
        if (sound) audio.tick()
      },
      onComplete: () => sound && audio.hit(),
    })
    return () => controls.stop()
  }, [value, duration, delay, reduce, sound])
  return (
    <span className={`tabular ${className}`} aria-label={format(value)}>
      <span aria-hidden>{format(display)}</span>
    </span>
  )
}
