import { analyze, type Stats } from './analyze'
import { classify, type PersonalityResult } from './personality'
import { roastLines } from './roast'
import type { BankId, Statement, TransferMatch } from './types'

export interface Wrapped {
  stats: Stats
  persona: PersonalityResult
  roast: string[]
  isDemo: boolean
  sources: { label: string; bank: BankId; count: number }[]
}

export function buildWrapped(statements: Statement[], matches: TransferMatch[], isDemo: boolean): Wrapped {
  const stats = analyze(statements, matches)
  return {
    stats,
    persona: classify(stats),
    roast: roastLines(stats),
    isDemo,
    sources: statements.map((s) => ({ label: s.fileLabel, bank: s.bank, count: s.transactions.length })),
  }
}
