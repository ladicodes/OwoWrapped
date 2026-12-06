import { monthLabel } from './dates'
import { formatCompact } from './money'
import type { Personality } from './personality'
import type { Wrapped } from './wrapped'

export interface ShareContent {
  personality: Personality
  period: string
  stats: { label: string; value: string }[]
  amounts: { label: string; value: string }[] | null
}

/**
 * Everything a share card may show. By construction it contains only the
 * personality, the coverage months, non-monetary counts/percentages and —
 * only when the user opts in — rounded aggregate totals. It never includes
 * descriptions, counterparties, references, account numbers or balances.
 */
export function shareContent(w: Wrapped, opts: { showAmounts: boolean }): ShareContent {
  const s = w.stats
  const period = s.coverage
    ? s.coverage.start.slice(0, 7) === s.coverage.end.slice(0, 7)
      ? monthLabel(s.coverage.start.slice(0, 7))
      : `${monthLabel(s.coverage.start.slice(0, 7), true)} – ${monthLabel(s.coverage.end.slice(0, 7))}`
    : '2026'
  return {
    personality: w.persona.personality,
    period,
    stats: w.persona.stats.slice(0, 3),
    amounts: opts.showAmounts
      ? [
          { label: 'Money in', value: formatCompact(s.adj.inMinor, s.currency) },
          { label: 'Money out', value: formatCompact(s.adj.outMinor, s.currency) },
        ]
      : null,
  }
}
