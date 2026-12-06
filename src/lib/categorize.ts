import type { Category, Direction } from './types'

/**
 * Keyword rules. Deliberately conservative: anything that does not match a
 * clear keyword stays Uncategorized. Order matters — first match wins.
 */
interface Rule {
  category: Category
  pattern: RegExp
  direction?: Direction
}

export const BANK_CHARGE_PATTERN =
  /\b(sms|alert|transfer|nip|maint(enance)?|card|account|acct|bank|service|ussd|withdrawal|pos)\s*(charges?|fees?|chg)\b|\bstamp\s*duty\b|\be?mtl\b|electronic\s*money\s*transfer\s*levy|\bvat\b|v\.a\.t|\bcommission\b|\bcot\b|\blevy\b/i

export const AIRTIME_DATA_PATTERN =
  /\b(airtime|data\s*(bundle|plan|sub|purchase|topup|top-up)?\b|recharge|vtu|mtn|airtel|glo\b|globacom|9mobile|etisalat|smile\s*(4g|data)|spectranet)/i

export const SUBSCRIPTION_SERVICES: { name: string; pattern: RegExp }[] = [
  { name: 'Netflix', pattern: /netflix/i },
  { name: 'Spotify', pattern: /spotify/i },
  { name: 'Apple', pattern: /apple\.com|itunes|apple\s*(music|one|tv)|icloud/i },
  { name: 'YouTube Premium', pattern: /youtube/i },
  { name: 'Google', pattern: /google\s*(one|storage|play|\*)/i },
  { name: 'Showmax', pattern: /showmax/i },
  { name: 'DStv', pattern: /dstv|multichoice/i },
  { name: 'GOtv', pattern: /gotv/i },
  { name: 'Startimes', pattern: /startimes/i },
  { name: 'Prime Video', pattern: /prime\s*video|amazon\s*prime/i },
  { name: 'ChatGPT / OpenAI', pattern: /openai|chatgpt/i },
  { name: 'Canva', pattern: /canva/i },
  { name: 'Boomplay', pattern: /boomplay/i },
  { name: 'Audiomack', pattern: /audiomack/i },
  { name: 'Microsoft', pattern: /microsoft|xbox/i },
  { name: 'Gym membership', pattern: /\bgym\b|fitness/i },
]

export const SAVINGS_PATTERN =
  /\b(piggyvest|piggy\s*bank|cowrywise|risevest|rise\s*vest|bamboo|trove|chaka|owealth|spend\s*\+?\s*save|target\s*savings|fixed\s*deposit|savings?\s*(plan|wallet|vault|pocket)|investment|mutual\s*fund|treasury\s*bill|t-?bills?|money\s*market|stash|safelock|flex\s*naira)/i

const RULES: Rule[] = [
  { category: 'Refunds & Reversals', pattern: /\b(revers(al|ed)?|rvsl|refund(ed)?)\b/i, direction: 'credit' },
  { category: 'Bank Charges', pattern: BANK_CHARGE_PATTERN, direction: 'debit' },
  { category: 'Savings & Investment', pattern: SAVINGS_PATTERN },
  { category: 'Airtime & Data', pattern: AIRTIME_DATA_PATTERN, direction: 'debit' },
  ...SUBSCRIPTION_SERVICES.map((s) => ({ category: 'Subscriptions' as Category, pattern: s.pattern, direction: 'debit' as Direction })),
  { category: 'Betting & Gaming', pattern: /\b(bet9ja|sportybet|betking|1xbet|nairabet|merrybet|betway|msport|bangbet|accessbet|lottery|lotto)\b/i, direction: 'debit' },
  { category: 'Bills & Utilities', pattern: /\b(electricity|prepaid\s*meter|ikedc|ekedc|aedc|phed|ibedc|eedc|kedco|jed\b|disco|nepa|power\s*bill|water\s*bill|waste|lawma|internet\s*bill|cable\s*tv|tv\s*sub)/i, direction: 'debit' },
  { category: 'Cash Withdrawal', pattern: /\b(atm\s*(withdrawal|wdl|cash)|cash\s*withdrawal|pos\s*withdrawal|withdrawal\s*at\s*atm|atm\b)/i, direction: 'debit' },
  { category: 'Transport', pattern: /\b(uber|bolt|indrive|in-drive|rida|taxify|lagride|brt|cowry\s*card|keke|fuel|petrol|filling\s*station|total\s*energies|mobil|conoil|ardova|nnpc|oando|airpeace|air\s*peace|arik|ibom\s*air|united\s*nigeria|overland|peace\s*mass|gig\s*motors|god\s*is\s*good\s*motors|toll)/i, direction: 'debit' },
  { category: 'Food & Drinks', pattern: /\b(restaurant|eatery|kitchen|suya|shawarma|pizza|burger|chicken\s*republic|kfc|domino|cafe|caf[eé]|coffee|bakery|food|chowdeck|glovo|jumia\s*food|heyfood|foodcourt|bar\s*&|lounge|grill|buka|bukka|canteen|drinks?)\b/i, direction: 'debit' },
  { category: 'Shopping', pattern: /\b(jumia|konga|shoprite|spar|supermarket|mall|store|stores|boutique|market|amazon|aliexpress|temu|shein|ebay|pos\s*purchase|web\s*purchase|purchase)\b/i, direction: 'debit' },
  { category: 'Salary (labelled)', pattern: /\b(salary|payroll|wages?)\b/i, direction: 'credit' },
  { category: 'Transfers', pattern: /\b(trf|transfer|nip|instant\s*payment|mobile\s*transfer|inward|outward|tnf|xfer|from\s|to\s)/i },
]

export function categorize(description: string, direction: Direction): Category {
  const text = description || ''
  for (const rule of RULES) {
    if (rule.direction && rule.direction !== direction) continue
    if (rule.pattern.test(text)) return rule.category
  }
  return 'Uncategorized'
}

export function subscriptionName(description: string): string | null {
  for (const s of SUBSCRIPTION_SERVICES) if (s.pattern.test(description)) return s.name
  return null
}

/** Categories that are never used for jokes or share cards. */
export const SENSITIVE_CATEGORIES: Category[] = ['Betting & Gaming']

export const FAILED_PATTERN = /\b(failed|unsuccessful|declined|not\s*successful)\b/i
export const REVERSAL_PATTERN = /\b(revers(al|ed)?|rvsl|refund(ed)?|rev\b)/i
