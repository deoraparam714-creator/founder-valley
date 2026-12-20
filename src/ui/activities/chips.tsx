import { millions, money, STAT_META } from '../../game/format'
import type { CardOption, Resources } from '../../game/types'

const ORDER: (keyof Resources)[] = ['cash', 'mrr', 'users', 'runway', 'product', 'brand', 'morale', 'valuation']

export type Chip = { label: string; good: boolean }

/** Visible stat changes as small green/red chips (plus any extra chips). */
export function DeltaChips({ delta, extra = [], size = 'md' }: { delta: Partial<Resources>; extra?: Chip[]; size?: 'sm' | 'md' }) {
  const chips = ORDER.filter((k) => delta[k] !== undefined).map((k) => {
    const d = delta[k]!
    const label = Number.isFinite(d) ? `${STAT_META[k].label} ${STAT_META[k].dfmt(d)}` : `${STAT_META[k].label} ∞`
    return { label, good: d > 0 }
  })
  const all = [...chips, ...extra]
  if (!all.length) return <span className="text-[12px] text-cream/40">No immediate change</span>
  return (
    <div className={`flex flex-wrap ${size === 'sm' ? 'gap-1' : 'gap-1.5'}`}>
      {all.map((c, i) => (
        <span
          key={i}
          className={`rounded-md px-1.5 py-0.5 font-mono font-bold whitespace-nowrap ${size === 'sm' ? 'text-[10.5px]' : 'text-[11px]'} ${
            c.good ? 'bg-good/15 text-good' : 'bg-bad/15 text-bad'
          }`}
        >
          {c.label}
        </span>
      ))}
    </div>
  )
}

/** The levers that don't show on the HUD: equity, burn, a priced round, pitch strength, time. */
export function hiddenChips(opt: CardOption): Chip[] {
  const out: Chip[] = []
  const a = opt.effect.add ?? {}
  if (a.equity) out.push({ label: `Equity ${a.equity > 0 ? '+' : '−'}${Math.abs(a.equity)}%`, good: a.equity > 0 })
  if (a.burn) out.push({ label: `Burn ${a.burn > 0 ? '+' : '−'}${money(Math.abs(a.burn))}/mo`, good: a.burn < 0 })
  if (opt.effect.set?.lastPricedPost) out.push({ label: `Priced at ${millions(opt.effect.set.lastPricedPost)} post`, good: false })
  if (opt.pitchMod) out.push({ label: `Pitch ${opt.pitchMod > 0 ? '+' : '−'}${Math.abs(opt.pitchMod)}`, good: opt.pitchMod > 0 })
  const months = opt.months ?? 1
  out.push({ label: months === 0 ? '⏱ Same day' : `⏱ ${months} month${months > 1 ? 's' : ''}`, good: months === 0 })
  return out
}
