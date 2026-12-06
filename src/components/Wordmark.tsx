/** Original OwoWrapped wordmark: two coin "o"s around a "w", plus an italic serif "wrapped". */
export function Wordmark({ className = '', tone = 'lime' }: { className?: string; tone?: 'lime' | 'ink' | 'paper' }) {
  const coin = tone === 'ink' ? '#0A0A0A' : tone === 'paper' ? '#F3EEE3' : '#C6FF3D'
  const text = tone === 'ink' ? 'text-ink' : 'text-paper'
  return (
    <span className={`inline-flex items-baseline gap-[0.08em] font-display font-extrabold leading-none tracking-tight select-none ${text} ${className}`} aria-label="OwoWrapped">
      <span aria-hidden className="inline-flex items-center gap-[0.02em]">
        <Coin color={coin} />
        <span className="-mx-[0.02em]">w</span>
        <Coin color={coin} filled />
      </span>
      <span aria-hidden className="font-serif font-normal italic tracking-normal" style={{ color: coin }}>
        wrapped
      </span>
    </span>
  )
}

function Coin({ color, filled = false }: { color: string; filled?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="inline-block h-[0.72em] w-[0.72em] translate-y-[0.04em]" aria-hidden>
      <circle cx="12" cy="12" r="9" fill={filled ? color : 'none'} stroke={color} strokeWidth="4.2" />
      <path d="M8.5 9.5 L15.5 14.5 M8.5 14.5 L15.5 9.5" stroke={filled ? '#0A0A0A' : color} strokeWidth="1.6" strokeLinecap="round" opacity={filled ? 0.9 : 0} />
    </svg>
  )
}
