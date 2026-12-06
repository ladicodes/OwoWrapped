import type { Stats } from './analyze'
import { monthLabel, WEEKDAYS } from './dates'
import { formatCount } from './money'

/**
 * Roast lines are templates filled with verified statistics only.
 * Rules: never joke about low income, debt, hardship, betting, health,
 * religion, or any named counterparty. Every line needs its condition met.
 */
interface Template {
  when: (s: Stats) => boolean
  line: (s: Stats) => string
}

const TEMPLATES: Template[] = [
  { when: (s) => s.airtime.count >= 30, line: (s) => `You bought airtime or data ${formatCount(s.airtime.count)} times. Your network provider should invite you to their AGM.` },
  { when: (s) => s.airtime.count >= 10 && s.airtime.count < 30, line: (s) => `${formatCount(s.airtime.count)} data top-ups. Your phone is the most loyal customer in this relationship.` },
  { when: (s) => s.small.count >= 50, line: (s) => `Small small, your ${formatCount(s.small.count)} tiny transactions formed a committee and elected a chairman.` },
  { when: (s) => s.transferOutCount >= 100, line: (s) => `${formatCount(s.transferOutCount)} transfers out. Your transfer button deserves annual leave and a 13th-month bonus.` },
  { when: (s) => s.adj.count >= 600, line: (s) => `${formatCount(s.adj.count)} transactions. Your account saw more movement than Third Mainland Bridge at 7am.` },
  { when: (s) => s.charges.count >= 40, line: (s) => `Your bank charged you ${formatCount(s.charges.count)} times. At this point you're a shareholder who doesn't receive dividends.` },
  { when: (s) => s.subscriptions.length >= 3, line: (s) => `${s.subscriptions.length} subscriptions running. You're not watching all of them — they're watching you.` },
  { when: (s) => s.weekendOutShare >= 0.45, line: () => `Weekdays: budget meetings. Weekends: budget? Which budget?` },
  { when: (s) => !!s.busiestMonth && s.busiestMonth.count >= 60, line: (s) => `${monthLabel(s.busiestMonth!.month)} had ${formatCount(s.busiestMonth!.count)} transactions. Whatever happened that month, your banking app remembers.` },
  { when: (s) => !!s.longestStreak && s.longestStreak.days >= 14, line: (s) => `${s.longestStreak!.days} days straight of transactions. Even generator takes a break for servicing.` },
  { when: (s) => s.weekdayCounts[s.busiestWeekday] > 0, line: (s) => `${WEEKDAYS[s.busiestWeekday]} is your money's favourite day. Your account has a standing appointment.` },
  { when: (s) => s.savings.outCount >= 6, line: (s) => `${formatCount(s.savings.outCount)} savings moves. Future you is already planning the thank-you speech.` },
  { when: (s) => s.activeDays > 0 && s.adj.count / s.activeDays >= 4, line: (s) => `About ${(s.adj.count / s.activeDays).toFixed(1)} transactions on every active day. Your fingers have done CrossFit.` },
]

export function roastLines(s: Stats, max = 5): string[] {
  return TEMPLATES.filter((t) => t.when(s)).slice(0, max).map((t) => t.line(s))
}

export const ROAST_FALLBACK = 'Your statement was so calm we could not find anything to roast. Respect.'
