import type { BankId } from './types'

/**
 * Bank registry.
 *
 * Support levels are honest:
 *  - 'verified'  — a bank-specific adapter tested against a real, sanitised sample.
 *  - 'generic'   — no verified sample yet; imports go through the generic table reader
 *                  (header detection + manual column mapping) and the user checks a preview.
 *
 * No bank is marked verified in this MVP because no sanitised real statements were
 * available to test against. Adding one = add an adapter in parsers/adapters.ts plus a
 * sanitised fixture and test, then flip `support` to 'verified'.
 */
export interface BankInfo {
  id: BankId
  name: string
  short: string
  /** Brand-neutral chip colour used only inside OwoWrapped UI. */
  tone: string
  support: 'verified' | 'generic'
  /** Patterns searched only in the statement header area (not narrations). */
  detect: RegExp[]
}

export const BANKS: BankInfo[] = [
  { id: 'gtbank', name: 'GTBank', short: 'GTB', tone: '#F26B21', support: 'generic', detect: [/guaranty\s*trust/i, /\bgtbank\b/i, /\bgtco\b/i] },
  { id: 'access', name: 'Access Bank', short: 'ACC', tone: '#F7941D', support: 'generic', detect: [/access\s*bank/i] },
  { id: 'zenith', name: 'Zenith Bank', short: 'ZEN', tone: '#E21B23', support: 'generic', detect: [/zenith\s*bank/i] },
  { id: 'firstbank', name: 'FirstBank', short: 'FBN', tone: '#2A5DAA', support: 'generic', detect: [/first\s*bank\s*of\s*nigeria/i, /\bfirstbank\b/i] },
  { id: 'uba', name: 'UBA', short: 'UBA', tone: '#D71E28', support: 'generic', detect: [/united\s*bank\s*for\s*africa/i] },
  { id: 'opay', name: 'OPay', short: 'OPY', tone: '#1DCF9F', support: 'generic', detect: [/\bopay\s*(digital|account|wallet|statement)/i] },
  { id: 'palmpay', name: 'PalmPay', short: 'PPY', tone: '#7B3FE4', support: 'generic', detect: [/\bpalmpay\b/i] },
  { id: 'kuda', name: 'Kuda', short: 'KDA', tone: '#40196D', support: 'generic', detect: [/\bkuda\s*(microfinance|mfb|bank)/i] },
  { id: 'moniepoint', name: 'Moniepoint', short: 'MNP', tone: '#0357EE', support: 'generic', detect: [/\bmoniepoint\b/i] },
  { id: 'sterling', name: 'Sterling / OneBank', short: 'STR', tone: '#DB353A', support: 'generic', detect: [/sterling\s*bank/i, /\bonebank\b/i] },
  { id: 'other', name: 'Other banks', short: 'OTH', tone: '#C8E26B', support: 'generic', detect: [] },
]

export function bankById(id: BankId): BankInfo {
  return BANKS.find((b) => b.id === id) ?? BANKS[BANKS.length - 1]
}

/**
 * Detect a bank from the statement header text (the lines before the
 * transaction table). Narrations are excluded on purpose: a GTBank statement
 * can mention "OPAY" in a transfer narration. Returns null unless exactly one
 * bank matches.
 */
export function detectBank(headerText: string): BankId | null {
  const hits = BANKS.filter((b) => b.detect.some((re) => re.test(headerText)))
  return hits.length === 1 ? hits[0].id : null
}
