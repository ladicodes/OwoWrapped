import { categorize } from './categorize'
import { addDays, dayDiff } from './dates'
import type { Direction, Statement, Transaction } from './types'

/**
 * Fictional demo data. Every name, business and amount here is invented and
 * generated from a fixed seed, so the demo is identical on every run.
 */
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const PEOPLE = ['Tolu Ade', 'Chika Obi', 'Musa Bello', 'Ifeoma Eze', 'Kunle Ajayi', 'Zainab Sule', 'Emeka Nwosu', 'Funke Bakare', 'Seyi Coker', 'Ngozi Uche', 'Dayo Ola', 'Halima Garba', 'Obinna Ike', 'Yemi Ojo', 'Sade Lawal', 'Bayo Alabi']
const FOOD = ['CHOWDECK FOOD ORDER', 'MAMA T KITCHEN SURULERE', 'SUYA SPOT YABA', 'SHAWARMA HUB IKEJA', 'CAFE NEO-STYLE COFFEE', 'FOODCOURT LEKKI']
const SHOP = ['JUMIA ORDER', 'POS PURCHASE - CORNER STORES', 'SUPERMARKET - FRESHMART', 'KONGA ORDER']
const RIDES = ['BOLT RIDE', 'UBER TRIP', 'FUEL - FILLING STATION']

export const DEMO_START = '2026-01-01'
export const DEMO_END = '2026-11-30'

export function buildDemo(): Statement[] {
  const rnd = mulberry32(20260101)
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)]
  const between = (lo: number, hi: number) => Math.round(lo + rnd() * (hi - lo))
  const naira = (lo: number, hi: number, step = 50) => Math.round(between(lo, hi) / step) * step * 100

  const a: Transaction[] = []
  const b: Transaction[] = []
  const push = (list: Transaction[], source: string, date: string, description: string, amountMinor: number, direction: Direction) => {
    list.push({ id: `${source}:${list.length}`, date, description, amountMinor, direction, currency: 'NGN', source, category: categorize(description, direction) })
  }

  const days = dayDiff(DEMO_START, DEMO_END) + 1
  for (let i = 0; i < days; i++) {
    const date = addDays(DEMO_START, i)
    const dom = Number(date.slice(8, 10))
    const dow = new Date(date + 'T00:00:00Z').getUTCDay()
    const weekend = dow === 0 || dow === 6

    if (dom === 25) push(a, 'demo-a', date, 'SALARY PAYMENT - LAGOONSIDE LOGISTICS LTD', 545_000_00, 'credit')
    if (rnd() < 0.07) push(a, 'demo-a', date, `TRF FROM ${pick(PEOPLE).toUpperCase()} - DESIGN GIG`, naira(25_000, 140_000, 500), 'credit')
    if (rnd() < 0.05) push(a, 'demo-a', date, `TRF FROM ${pick(PEOPLE).toUpperCase()}`, naira(2_000, 30_000, 500), 'credit')

    // Data & airtime: the demo persona is very online.
    if (rnd() < 0.42) push(b, 'demo-b', date, pick(['MTN DATA BUNDLE 2.5GB', 'AIRTEL AIRTIME RECHARGE', 'MTN AIRTIME VTU', 'GLO DATA PLAN']), naira(300, 3_500, 100), 'debit')
    if (rnd() < (weekend ? 0.55 : 0.3)) push(b, 'demo-b', date, pick(FOOD), naira(1_500, weekend ? 18_000 : 7_500), 'debit')
    if (rnd() < 0.35) push(b, 'demo-b', date, pick(RIDES), naira(1_200, 9_000), 'debit')
    if (rnd() < 0.12) push(a, 'demo-a', date, pick(SHOP), naira(3_000, 45_000), 'debit')
    if (rnd() < 0.38) push(a, 'demo-a', date, `TRF TO ${pick(PEOPLE).toUpperCase()}`, naira(1_000, 35_000, 500), 'debit')

    if (dom === 3) push(a, 'demo-a', date, 'NETFLIX.COM SUBSCRIPTION', 7_000_00, 'debit')
    if (dom === 9) push(b, 'demo-b', date, 'SPOTIFY P1 PREMIUM', 1_900_00, 'debit')
    if (dom === 14) push(a, 'demo-a', date, 'DSTV COMPACT RENEWAL', 15_700_00, 'debit')
    if (dom === 6) push(a, 'demo-a', date, 'IKEDC PREPAID METER TOKEN', naira(15_000, 30_000, 1_000), 'debit')
    if (dom === 26 || dom === 11) push(a, 'demo-a', date, 'PIGGYVEST TARGET SAVINGS', 25_000_00, 'debit')
    if (dom === 27) push(a, 'demo-a', date, 'RENT CONTRIBUTION - TRF TO LANDLORD AGENT', 120_000_00, 'debit')
    if (dom === 28) push(a, 'demo-a', date, 'SMS ALERT CHARGES', 400_00, 'debit')
    if (rnd() < 0.3) push(a, 'demo-a', date, 'NIP TRANSFER CHARGE', 26_88, 'debit')
    if (rnd() < 0.08) push(a, 'demo-a', date, 'ELECTRONIC MONEY TRANSFER LEVY', 50_00, 'debit')

    // Funding the spending wallet from the main account: an internal transfer pair.
    if (dom === 1 || dom === 15 || dom === 26) {
      const amt = naira(60_000, 110_000, 5_000)
      push(a, 'demo-a', date, 'TRF TO OWN WALLET', amt, 'debit')
      push(b, 'demo-b', date, 'WALLET TOP-UP FROM LINKED ACCOUNT', amt, 'credit')
    }
  }
  // A failed transfer and its reversal.
  push(a, 'demo-a', '2026-07-18', 'TRF TO KUNLE AJAYI', 50_000_00, 'debit')
  push(a, 'demo-a', '2026-07-19', 'REVERSAL: TRF TO KUNLE AJAYI', 50_000_00, 'credit')
  // A December-style owambe weekend in November.
  push(b, 'demo-b', '2026-11-21', 'GRILL & LOUNGE VI', 64_500_00, 'debit')
  push(a, 'demo-a', '2026-11-21', 'ASO-EBI - TRF TO IFEOMA EZE', 85_000_00, 'debit')

  const sort = (l: Transaction[]) => l.sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0)).map((t, i) => ({ ...t, id: `${t.source}:${i}` }))
  const mk = (id: string, label: string, txns: Transaction[]): Statement => ({
    id,
    fileLabel: label,
    kind: 'csv',
    bank: 'other',
    transactions: sort(txns),
    period: { start: DEMO_START, end: DEMO_END },
    warnings: [],
    skippedRows: 0,
    mapping: { date: 0, description: 1, amount: 2 },
  })
  return [mk('demo-a', 'Fictional main account', a), mk('demo-b', 'Fictional spending wallet', b)]
}
