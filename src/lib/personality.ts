import type { Stats } from './analyze'
import { formatCount } from './money'

export type PersonalityId =
  | 'odogwu'
  | 'chairman'
  | 'investor'
  | 'enjoyment'
  | 'sapa'
  | 'data'
  | 'lowkey'
  | 'transfer'
  | 'softlife'
  | 'budget'

export interface Personality {
  id: PersonalityId
  name: string
  line: string
  description: string
  bg: string
  fg: string
  accent: string
  motif: 'crown' | 'stamp' | 'stairs' | 'confetti' | 'shield' | 'signal' | 'moon' | 'arrows' | 'wave' | 'grid'
}

export const PERSONALITIES: Record<PersonalityId, Personality> = {
  odogwu: { id: 'odogwu', name: 'Odogwu', line: 'When you move, the ground knows.', description: 'You no dey do small-small. A few big moves carried most of your outflow — when Odogwu decides, it is decided.', bg: '#E8B931', fg: '#120F08', accent: '#7A1F0E', motif: 'crown' },
  chairman: { id: 'chairman', name: 'Chairman', line: 'Everybody’s chairman, one alert at a time.', description: 'Your money travelled to plenty different destinations. You run a whole board of directors from one banking app.', bg: '#0F3D2E', fg: '#F3EEE3', accent: '#C6FF3D', motif: 'stamp' },
  investor: { id: 'investor', name: 'The Investor', line: 'Future you is clapping.', description: 'A clear slice of your money went to identifiable savings and investment platforms. Small small, the pot dey grow.', bg: '#1C2B5A', fg: '#F3EEE3', accent: '#7CF0B4', motif: 'stairs' },
  enjoyment: { id: 'enjoyment', name: 'Enjoyment Minister', line: 'Portfolio: vibes. Ministry: owambe.', description: 'Food, drinks and weekends got serious funding. You no come this life to suffer, and your statement agrees.', bg: '#FF4D2E', fg: '#140A06', accent: '#FFE7A8', motif: 'confetti' },
  sapa: { id: 'sapa', name: 'Sapa Strategist', line: 'Small small, still standing.', description: 'Most of your moves were small and deliberate. You stretch every naira like agbada fabric — strategic, not stingy.', bg: '#2B2B2B', fg: '#F3EEE3', accent: '#FFC21A', motif: 'shield' },
  data: { id: 'data', name: 'Data Minister', line: 'Your SIM card has a pension plan.', description: 'Airtime and data purchases kept showing up. Your network provider should send you a hamper this December.', bg: '#FF8A1F', fg: '#140A02', accent: '#0A0A0A', motif: 'signal' },
  lowkey: { id: 'lowkey', name: 'Lowkey Legend', line: 'Quiet account, loud peace of mind.', description: 'Your statement no dey make noise. Few transactions, no wahala — you move in silence like a premium generator.', bg: '#141414', fg: '#F3EEE3', accent: '#C6FF3D', motif: 'moon' },
  transfer: { id: 'transfer', name: 'Transfer General', line: 'Commander of the send button.', description: 'Transfers made up most of your outgoing moves. Your thumb knows the way to "Send Money" with its eyes closed.', bg: '#C6FF3D', fg: '#0A0A0A', accent: '#0A0A0A', motif: 'arrows' },
  softlife: { id: 'softlife', name: 'Soft Life Ambassador', line: 'Subscribed to the good life.', description: 'Streaming, subscriptions and shopping kept your days soft. Life is hard, but your account said "not today".', bg: '#FF7AB6', fg: '#1A0710', accent: '#3A0B22', motif: 'wave' },
  budget: { id: 'budget', name: 'Budget Boss', line: 'Spreadsheet energy, Naija heart.', description: 'Across the full months on these statements, more came in than went out most of the time. Discipline with a smile.', bg: '#F3EEE3', fg: '#0A0A0A', accent: '#0F3D2E', motif: 'grid' },
}

export interface PersonalityResult {
  personality: Personality
  /** Why it was assigned, in plain words, based only on computed statistics. */
  reasons: string[]
  /** Up to three supporting stats (label + value). Non-monetary so they are safe for share cards. */
  stats: { label: string; value: string }[]
  /** Every rule's score, for transparency. */
  scores: { id: PersonalityId; score: number }[]
}

const pct = (x: number) => `${Math.round(x * 100)}%`

type Rule = { id: PersonalityId; score: (s: Stats) => number; reasons: (s: Stats) => string[]; stats: (s: Stats) => { label: string; value: string }[] }

const share = (s: Stats, cat: string) => s.categories.find((c) => c.category === cat)?.share ?? 0
const countShare = (n: number, s: Stats) => (s.adj.outCount ? n / s.adj.outCount : 0)

/**
 * Each rule returns a score where >= 1 means "threshold met". Highest score wins;
 * ties resolve by the fixed order below. Lowkey Legend is the fallback.
 */
const RULES: Rule[] = [
  {
    id: 'investor',
    score: (s) => (s.savings.outCount >= 3 ? (s.adj.outMinor ? s.savings.outMinor / s.adj.outMinor : 0) / 0.1 : 0),
    reasons: (s) => [`${pct(s.adj.outMinor ? s.savings.outMinor / s.adj.outMinor : 0)} of your adjusted outflow went to identifiable savings or investment platforms (${s.savings.outCount} transactions).`],
    stats: (s) => [{ label: 'Savings moves', value: formatCount(s.savings.outCount) }],
  },
  {
    id: 'data',
    score: (s) => Math.max(s.airtime.count / 40, countShare(s.airtime.count, s) / 0.15),
    reasons: (s) => [`You bought airtime or data ${formatCount(s.airtime.count)} times — ${pct(countShare(s.airtime.count, s))} of your outgoing transactions.`],
    stats: (s) => [{ label: 'Airtime & data buys', value: formatCount(s.airtime.count) }],
  },
  {
    id: 'softlife',
    score: (s) => Math.max(s.subscriptions.length / 3, (share(s, 'Subscriptions') + share(s, 'Shopping')) / 0.2),
    reasons: (s) => [`${s.subscriptions.length} identifiable subscription service(s), and ${pct(share(s, 'Subscriptions') + share(s, 'Shopping'))} of outflow on subscriptions and shopping.`],
    stats: (s) => [{ label: 'Subscriptions found', value: formatCount(s.subscriptions.length) }],
  },
  {
    id: 'enjoyment',
    score: (s) => Math.max(share(s, 'Food & Drinks') / 0.15, s.weekendOutShare / 0.45),
    reasons: (s) => [`${pct(share(s, 'Food & Drinks'))} of outflow on food & drinks; ${pct(s.weekendOutShare)} of outflow happened on weekends.`],
    stats: (s) => [{ label: 'Weekend share of spend', value: pct(s.weekendOutShare) }],
  },
  {
    id: 'chairman',
    score: (s) => s.distinctRecipients / 15,
    reasons: (s) => [`Your transfers went to at least ${s.distinctRecipients} different recipients we could identify from narrations.`],
    stats: (s) => [{ label: 'Different recipients', value: formatCount(s.distinctRecipients) }],
  },
  {
    id: 'transfer',
    score: (s) => (s.adj.outCount >= 20 ? countShare(s.transferOutCount, s) / 0.5 : 0),
    reasons: (s) => [`${pct(countShare(s.transferOutCount, s))} of your outgoing transactions were transfers.`],
    stats: (s) => [{ label: 'Transfers out', value: formatCount(s.transferOutCount) }],
  },
  {
    id: 'odogwu',
    score: (s) => (s.adj.outCount >= 10 ? s.topFiveOutShare / 0.4 : 0),
    reasons: (s) => [`Your five biggest outgoing transactions made up ${pct(s.topFiveOutShare)} of all your adjusted outflow.`],
    stats: (s) => [{ label: 'Top-5 share of outflow', value: pct(s.topFiveOutShare) }],
  },
  {
    id: 'budget',
    score: (s) => (s.fullMonthsInAboveOut.of >= 3 ? s.fullMonthsInAboveOut.months / s.fullMonthsInAboveOut.of / 0.75 : 0),
    reasons: (s) => [`In ${s.fullMonthsInAboveOut.months} of ${s.fullMonthsInAboveOut.of} full months on these statements, money in was higher than money out.`],
    stats: (s) => [{ label: 'Months in the green', value: `${s.fullMonthsInAboveOut.months}/${s.fullMonthsInAboveOut.of}` }],
  },
  {
    id: 'sapa',
    score: (s) => (s.adj.outCount >= 20 ? countShare(s.small.count, s) / 0.75 : 0),
    reasons: (s) => [`${pct(countShare(s.small.count, s))} of your outgoing transactions were under ₦5,000.`],
    stats: (s) => [{ label: 'Moves under ₦5k', value: formatCount(s.small.count) }],
  },
  {
    id: 'lowkey',
    score: (s) => (s.coverage && s.coverage.days > 0 ? (s.adj.count / s.coverage.days <= 0.6 ? 1 : 0.5) : 1),
    reasons: (s) => [s.coverage ? `About ${(s.adj.count / Math.max(1, s.coverage.days)).toFixed(1)} transactions per day over ${s.coverage.days} days — calm and collected.` : 'A quiet statement.'],
    stats: (s) => [{ label: 'Active days', value: formatCount(s.activeDays) }],
  },
]

export function classify(s: Stats): PersonalityResult {
  const scored = RULES.map((r, order) => ({ r, order, score: Number.isFinite(r.score(s)) ? r.score(s) : 0 }))
  const qualifying = scored.filter((x) => x.score >= 1)
  const winner = (qualifying.length ? qualifying : scored.filter((x) => x.r.id === 'lowkey')).sort((a, b) => b.score - a.score || a.order - b.order)[0]
  const stats = [
    ...winner.r.stats(s),
    { label: 'Transactions', value: formatCount(s.adj.count) },
    { label: 'Active days', value: formatCount(s.activeDays) },
  ].filter((v, i, arr) => arr.findIndex((x) => x.label === v.label) === i).slice(0, 3)
  return {
    personality: PERSONALITIES[winner.r.id],
    reasons: winner.r.reasons(s),
    stats,
    scores: scored.map((x) => ({ id: x.r.id, score: Math.round(x.score * 100) / 100 })),
  }
}
