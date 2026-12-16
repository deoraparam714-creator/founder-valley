import type { Resources } from './types'

export function money(k: number): string {
  // k is $K
  const sign = k < 0 ? '−' : ''
  const a = Math.abs(k)
  if (a >= 1000) return `${sign}$${(a / 1000).toFixed(a >= 10000 ? 0 : 2).replace(/\.?0+$/, '')}M`
  if (a >= 10) return `${sign}$${Math.round(a)}K`
  if (a >= 1) return `${sign}$${a.toFixed(1).replace(/\.0$/, '')}K`
  return `${sign}$${Math.round(a * 1000)}`
}

export function millions(m: number): string {
  const sign = m < 0 ? '−' : ''
  return `${sign}$${Math.abs(m).toFixed(Math.abs(m) >= 10 ? 1 : 2).replace(/0$/, '')}M`
}

export function compact(n: number): string {
  const a = Math.abs(n)
  const sign = n < 0 ? '−' : ''
  if (a >= 1000) return `${sign}${(a / 1000).toFixed(a >= 10000 ? 0 : 1).replace(/\.0$/, '')}K`
  return `${sign}${Math.round(a)}`
}

export function runwayLabel(r: number): string {
  if (!Number.isFinite(r)) return '∞'
  return r >= 10 ? `${Math.round(r)}` : r.toFixed(1).replace(/\.0$/, '')
}

export const STAT_META: Record<keyof Resources, { label: string; short: string; fmt: (v: number) => string; dfmt: (d: number) => string; unit?: string; bar?: boolean }> = {
  runway: { label: 'Runway', short: 'RUNWAY', fmt: (v) => runwayLabel(v), dfmt: (d) => `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1).replace(/\.0$/, '')} mo`, unit: 'mo' },
  cash: { label: 'Cash', short: 'CASH', fmt: money, dfmt: (d) => `${d > 0 ? '+' : ''}${money(d)}` },
  users: { label: 'Users', short: 'USERS', fmt: compact, dfmt: (d) => `${d > 0 ? '+' : ''}${compact(d)}` },
  mrr: { label: 'MRR', short: 'MRR', fmt: money, dfmt: (d) => `${d > 0 ? '+' : ''}${money(d)}` },
  product: { label: 'Product', short: 'PRODUCT', fmt: (v) => `${Math.round(v)}`, dfmt: (d) => `${d > 0 ? '+' : '−'}${Math.abs(Math.round(d))}`, bar: true },
  brand: { label: 'Brand', short: 'BRAND', fmt: (v) => `${Math.round(v)}`, dfmt: (d) => `${d > 0 ? '+' : '−'}${Math.abs(Math.round(d))}`, bar: true },
  morale: { label: 'Morale', short: 'MORALE', fmt: (v) => `${Math.round(v)}`, dfmt: (d) => `${d > 0 ? '+' : '−'}${Math.abs(Math.round(d))}`, bar: true },
  valuation: { label: 'Valuation', short: 'VALUATION', fmt: millions, dfmt: (d) => `${d > 0 ? '+' : ''}${millions(d)}` },
}

export function pct(n: number) {
  return `${Math.round(n * 10) / 10}%`
}
