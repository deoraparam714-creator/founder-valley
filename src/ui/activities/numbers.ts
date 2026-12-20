/**
 * Reading the player's real numbers: values, plain-language clues and month-by-month projections.
 * Everything comes from the live store and the same simulation the game runs (sim.ts), so a clue is never story text.
 */
import { compact, millions, money, runwayLabel } from '../../game/format'
import { applyEffect, tickMonth } from '../../game/sim'
import type { DecisionCard, DecisionLogEntry, Stats } from '../../game/types'
import type { Metric } from './types'

export const METRIC_LABEL: Record<Metric, string> = {
  cash: 'Cash',
  mrr: 'MRR',
  users: 'Users',
  runway: 'Runway',
  burn: 'Burn',
  morale: 'Morale',
  product: 'Product',
  brand: 'Brand',
  equity: 'You own',
  valuation: 'Valuation',
}

export function metricNumber(m: Metric, s: Stats): number {
  if (m === 'runway') return Number.isFinite(s.runway) ? s.runway : 36
  return s[m] as number
}

export function fmtMetric(m: Metric, v: number): string {
  switch (m) {
    case 'cash':
    case 'mrr':
      return money(v)
    case 'burn':
      return `${money(v)}/mo`
    case 'users':
      return compact(v)
    case 'runway':
      return v >= 36 ? '∞' : `${runwayLabel(v)} mo`
    case 'equity':
      return `${Math.round(v * 10) / 10}%`
    case 'valuation':
      return millions(v)
    default:
      return `${Math.round(v)}`
  }
}

export function metricValue(m: Metric, s: Stats): string {
  if (m === 'runway' && !Number.isFinite(s.runway)) return '∞'
  return fmtMetric(m, metricNumber(m, s))
}

/** One honest sentence about a number, computed from the state (no story). */
export function clueFor(m: Metric, s: Stats): string {
  const net = s.burn - s.mrr
  switch (m) {
    case 'cash':
      return net > 0 ? `${money(s.cash)} in the bank, shrinking by ${money(net)} a month.` : `${money(s.cash)} in the bank, and it is growing.`
    case 'runway':
      return Number.isFinite(s.runway)
        ? `${runwayLabel(s.runway)} months until the bank hits zero, losing ${money(net)} a month.`
        : 'Revenue covers the burn. You are default alive.'
    case 'mrr':
      if (s.mrr <= 0) return 'Nobody pays yet. Every rupee out comes from the bank.'
      return `Revenue covers ${Math.round((s.mrr / Math.max(0.01, s.burn)) * 100)}% of what you spend each month.`
    case 'users':
      if (s.users <= 0) return 'No users yet.'
      if (s.mrr <= 0) return `${compact(s.users)} people use it. None of them pay.`
      return `${compact(s.users)} users, worth about ${money(s.mrr / s.users)} each a month.`
    case 'burn':
      return `Every month costs ${money(s.burn)}; revenue brings back ${money(s.mrr)}.`
    case 'morale':
      return s.morale >= 70 ? 'The team has energy to spare.' : s.morale >= 45 ? 'Steady, but nobody is fresh.' : 'The team is running low.'
    case 'product':
      return s.product >= 70
        ? 'Strong enough that revenue grows by itself.'
        : s.product >= 50
          ? 'Good enough to grow, slowly.'
          : s.product >= 35
            ? 'Barely holding on to paying customers.'
            : 'Weak: paying customers are leaving.'
    case 'brand':
      return `Word of mouth brings about ${Math.round(s.brand * 0.6)} new users a month.`
    case 'equity':
      return `You own ${s.equity}% of the company.`
    case 'valuation':
      return `The market would price the company around ${millions(s.valuation)}.`
  }
}

/** Now, then six months after taking each option (the same maths the game runs). */
export function projections(card: DecisionCard, s: Stats, months = 6): Record<string, Stats[]> {
  const out: Record<string, Stats[]> = {}
  for (const o of card.options) {
    const pts: Stats[] = [s]
    let t = applyEffect(s, o.effect)
    for (let m = 1; m <= months; m++) {
      t = tickMonth(t)
      pts.push(t)
    }
    out[o.id] = pts
  }
  return out
}

/** The company's real path so far: one point per month (the latest state in that month). */
export function history(log: DecisionLogEntry[], start: Stats, now: Stats, month: number): { month: number; s: Stats }[] {
  const byMonth = new Map<number, Stats>()
  byMonth.set(1, start)
  for (const e of log) byMonth.set(e.month + 1, e.after)
  byMonth.set(month, now)
  return [...byMonth.entries()].filter(([m]) => m <= month).sort((a, b) => a[0] - b[0]).map(([m, st]) => ({ month: m, s: st }))
}
