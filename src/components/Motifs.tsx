import { motion, useReducedMotion } from 'motion/react'
import type { Personality } from '../lib/personality'

/** Original geometric motifs, loosely inspired by adire resist-dye geometry. */
export function Rings({ color, className = '', spin = true }: { color: string; className?: string; spin?: boolean }) {
  const reduce = useReducedMotion()
  return (
    <motion.svg
      viewBox="0 0 200 200"
      className={className}
      aria-hidden
      animate={spin && !reduce ? { rotate: 360 } : undefined}
      transition={{ duration: 60, repeat: Infinity, ease: 'linear' }}
    >
      {[90, 74, 58, 42, 26].map((r, i) => (
        <circle key={r} cx="100" cy="100" r={r} fill="none" stroke={color} strokeWidth={i % 2 ? 2 : 7} strokeDasharray={i % 2 ? '2 7' : undefined} />
      ))}
      <circle cx="100" cy="100" r="10" fill={color} />
    </motion.svg>
  )
}

export function DotGrid({ color, className = '' }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden>
      {Array.from({ length: 100 }, (_, i) => (
        <circle key={i} cx={(i % 10) * 10 + 5} cy={Math.floor(i / 10) * 10 + 5} r={(i * 7) % 3 === 0 ? 2.6 : 1.4} fill={color} />
      ))}
    </svg>
  )
}

export function Zigzag({ color, className = '' }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 240 24" preserveAspectRatio="none" className={className} aria-hidden>
      <path d="M0 18 L12 6 L24 18 L36 6 L48 18 L60 6 L72 18 L84 6 L96 18 L108 6 L120 18 L132 6 L144 18 L156 6 L168 18 L180 6 L192 18 L204 6 L216 18 L228 6 L240 18" fill="none" stroke={color} strokeWidth="4" />
    </svg>
  )
}

export function Starburst({ color, className = '' }: { color: string; className?: string }) {
  const pts = Array.from({ length: 32 }, (_, i) => {
    const a = (i / 32) * Math.PI * 2
    const r = i % 2 ? 62 : 100
    return `${100 + Math.cos(a) * r},${100 + Math.sin(a) * r}`
  }).join(' ')
  return (
    <svg viewBox="0 0 200 200" className={className} aria-hidden>
      <polygon points={pts} fill={color} />
    </svg>
  )
}

/** Personality-specific emblem. */
export function PersonalityMotif({ p, className = '' }: { p: Personality; className?: string }) {
  const c = p.accent
  const f = p.fg
  switch (p.motif) {
    case 'crown':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          <path d="M30 140 L40 60 L75 100 L100 45 L125 100 L160 60 L170 140 Z" fill={c} />
          <rect x="30" y="148" width="140" height="16" fill={f} />
          {[40, 100, 160].map((x) => <circle key={x} cx={x} cy={x === 100 ? 40 : 55} r="9" fill={f} />)}
        </svg>
      )
    case 'stamp':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          <circle cx="100" cy="100" r="84" fill="none" stroke={c} strokeWidth="10" />
          <circle cx="100" cy="100" r="64" fill="none" stroke={c} strokeWidth="3" strokeDasharray="4 6" />
          <text x="100" y="112" textAnchor="middle" fontSize="38" fontWeight="800" fill={c} fontFamily="Bricolage Grotesque Variable, sans-serif">CHM</text>
        </svg>
      )
    case 'stairs':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={20 + i * 34} y={160 - i * 30} width="30" height={20 + i * 30} fill={i === 4 ? c : f} opacity={i === 4 ? 1 : 0.25 + i * 0.15} />)}
        </svg>
      )
    case 'confetti':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          {Array.from({ length: 26 }, (_, i) => (
            <rect key={i} x={(i * 53) % 180 + 5} y={(i * 37) % 180 + 5} width={i % 3 ? 10 : 18} height={i % 3 ? 18 : 8} transform={`rotate(${(i * 41) % 90} ${(i * 53) % 180 + 10} ${(i * 37) % 180 + 10})`} fill={i % 2 ? c : f} />
          ))}
        </svg>
      )
    case 'shield':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          <path d="M100 18 L168 44 L160 120 Q150 160 100 184 Q50 160 40 120 L32 44 Z" fill="none" stroke={c} strokeWidth="10" />
          <text x="100" y="122" textAnchor="middle" fontSize="64" fontWeight="800" fill={c} fontFamily="Bricolage Grotesque Variable, sans-serif">₦</text>
        </svg>
      )
    case 'signal':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          {[0, 1, 2, 3].map((i) => <rect key={i} x={30 + i * 38} y={150 - i * 34} width="28" height={30 + i * 34} rx="3" fill={c} />)}
        </svg>
      )
    case 'moon':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          <circle cx="100" cy="100" r="70" fill={c} />
          <circle cx="128" cy="82" r="62" fill={p.bg} />
        </svg>
      )
    case 'arrows':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          {[40, 90, 140].map((y, i) => (
            <path key={y} d={`M${20 + i * 12} ${y} H${150 + i * 6} M${130 + i * 6} ${y - 18} L${158 + i * 6} ${y} L${130 + i * 6} ${y + 18}`} fill="none" stroke={c} strokeWidth="12" strokeLinecap="square" />
          ))}
        </svg>
      )
    case 'wave':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          {[50, 90, 130, 170].map((y) => <path key={y} d={`M0 ${y} Q25 ${y - 24} 50 ${y} T100 ${y} T150 ${y} T200 ${y}`} fill="none" stroke={c} strokeWidth="9" />)}
        </svg>
      )
    case 'grid':
      return (
        <svg viewBox="0 0 200 200" className={className} aria-hidden>
          {Array.from({ length: 25 }, (_, i) => <rect key={i} x={20 + (i % 5) * 34} y={20 + Math.floor(i / 5) * 34} width="28" height="28" fill={i % 6 === 0 ? c : 'none'} stroke={c} strokeWidth="3" />)}
        </svg>
      )
  }
}
