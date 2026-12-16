import { ORIGINS } from './origins'
import type { Effect, FundingTerms, Founder, Resources, Stats } from './types'

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const round1 = (v: number) => Math.round(v * 10) / 10
const round2 = (v: number) => Math.round(v * 100) / 100

export const netBurn = (s: Pick<Stats, 'burn' | 'mrr'>) => s.burn - s.mrr

/** Months of runway at current net burn. Infinity = default alive. */
export function computeRunway(s: Pick<Stats, 'cash' | 'burn' | 'mrr'>): number {
  const nb = netBurn(s)
  if (nb <= 0) return Infinity
  return round1(Math.max(0, s.cash) / nb)
}

/**
 * Market-implied valuation in $M. Deliberately simple and legible so the
 * Professor can explain it: revenue dominates, then product, brand and reach.
 */
export function fairValue(s: Stats): number {
  const userContrib = Math.min(1.4, (s.users / 1000) * 0.22)
  let v =
    0.8 +
    s.mrr * 0.32 +
    userContrib +
    s.product * 0.014 +
    s.brand * 0.011 +
    s.marketMod
  if (s.morale < 30) v -= 0.3
  return round2(Math.max(0.5, v))
}

export function derive(s: Stats): Stats {
  const out = { ...s }
  out.product = clamp(Math.round(out.product), 0, 100)
  out.brand = clamp(Math.round(out.brand), 0, 100)
  out.morale = clamp(Math.round(out.morale), 0, 100)
  out.users = Math.max(0, Math.round(out.users))
  out.mrr = Math.max(0, round2(out.mrr))
  out.cash = round1(out.cash)
  out.burn = Math.max(2, round1(out.burn))
  out.equity = round1(clamp(out.equity, 0, 100))
  out.runway = computeRunway(out)
  out.valuation = fairValue(out)
  return out
}

export function initialStats(f: Founder): Stats {
  const o = ORIGINS[f.origin].start
  return derive({
    ...o,
    runway: 0,
    valuation: 0,
    equity: 100,
    lastPricedPost: null,
    marketMod: 0,
  })
}

export function applyEffect(s: Stats, e: Effect): Stats {
  const n: Stats = { ...s }
  if (e.mult) {
    for (const [k, v] of Object.entries(e.mult)) {
      ;(n as unknown as Record<string, number>)[k] *= v as number
    }
  }
  if (e.add) {
    for (const [k, v] of Object.entries(e.add)) {
      if (k === 'runway' || k === 'valuation') continue
      ;(n as unknown as Record<string, number>)[k] = ((n as unknown as Record<string, number>)[k] ?? 0) + (v as number)
    }
  }
  if (e.set) Object.assign(n, e.set)
  return derive(n)
}

/** One month of company life: revenue compounds (or churns), cash burns. */
export function tickMonth(s: Stats): Stats {
  const n: Stats = { ...s }
  // Organic MRR: good product compounds, weak product churns.
  if (n.mrr > 0) {
    const g = n.product >= 70 ? 0.12 : n.product >= 50 ? 0.07 : n.product >= 35 ? 0.02 : -0.06
    n.mrr = n.mrr * (1 + g)
  }
  // Word of mouth.
  const wom = n.brand / 1000 + (n.product >= 60 ? 0.03 : 0)
  n.users = n.users * (1 + wom) + n.brand * 0.6
  // Cash.
  n.cash = n.cash - n.burn + n.mrr
  // Morale drifts toward the middle, faster down when runway is scary.
  const rw = computeRunway(n)
  if (rw < 3) n.morale -= 4
  else if (n.morale > 60) n.morale -= 1
  return derive(n)
}

export function tickMonths(s: Stats, months: number): Stats {
  let n = s
  for (let i = 0; i < months; i++) n = tickMonth(n)
  return n
}

export type VisibleKey = keyof Resources
export const VISIBLE_KEYS: VisibleKey[] = ['runway', 'cash', 'users', 'mrr', 'product', 'brand', 'morale', 'valuation']

/** Visible deltas between two states (ignores tiny noise). */
export function diffVisible(a: Stats, b: Stats): Partial<Resources> {
  const out: Partial<Resources> = {}
  for (const k of VISIBLE_KEYS) {
    const av = a[k]
    const bv = b[k]
    if (!Number.isFinite(av) || !Number.isFinite(bv)) {
      if (av !== bv) out[k] = Number.isFinite(bv) ? bv - (Number.isFinite(av) ? av : bv) : Infinity
      continue
    }
    const d = bv - av
    const eps = k === 'valuation' || k === 'mrr' ? 0.04 : k === 'runway' ? 0.1 : 0.5
    if (Math.abs(d) >= eps) out[k] = d
  }
  return out
}

export function isLost(s: Stats): 'runway' | 'morale' | null {
  if (s.cash <= 0) return 'runway'
  if (s.morale <= 0) return 'morale'
  return null
}

/** Burn multiple = net cash burned / net new ARR (David Sacks). Lower is better; under 1 is elite, over 3 is a red flag. */
export function burnMultiple(netBurned: number, startMrr: number, endMrr: number): number | null {
  const newArr = (endMrr - startMrr) * 12
  if (newArr <= 0.5) return null
  return round1(Math.max(0, netBurned) / newArr)
}

export function termsFor(preMoney: number): FundingTerms {
  const pre = round2(preMoney)
  const raise = Math.max(250, Math.round((pre * 0.25 * 1000) / 50) * 50) // ~20% of post
  const post = round2(pre + raise / 1000)
  return { preMoney: pre, raise, postMoney: post, dilution: round1((raise / 1000 / post) * 100) }
}
