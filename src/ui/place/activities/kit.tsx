/** Shared bits for place activities: title, buttons, the reward note. */
import type { ReactNode } from 'react'
import type { LifeMeters } from '../../../game/life'
import { Icon, type IconName } from '../icons'
import type { Reward } from '../visit'

export const METER_STYLE: Record<keyof LifeMeters, { label: string; color: string; glyph: string }> = {
  social: { label: 'Social', color: '#ffd166', glyph: '◆' },
  functional: { label: 'Functional', color: '#7ee2a8', glyph: '▲' },
  emotional: { label: 'Emotional', color: '#ff8fab', glyph: '●' },
}

export function ActivityTitle({ icon, title, sub, color }: { icon: IconName; title: string; sub?: string; color: string }) {
  return (
    <div className="mb-3 flex items-start gap-3">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl" style={{ background: `${color}22`, color }}>
        <Icon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <div className="font-display text-[19px] leading-tight font-bold text-cream">{title}</div>
        {sub && <div className="mt-0.5 text-[12.5px] leading-snug text-cream/55">{sub}</div>}
      </div>
    </div>
  )
}

export function Btn({
  children,
  onClick,
  kind = 'primary',
  disabled,
  className = '',
  ...rest
}: {
  children: ReactNode
  onClick?: () => void
  kind?: 'primary' | 'ghost'
  disabled?: boolean
  className?: string
} & Record<`data-${string}`, string | boolean | undefined>) {
  const base = 'rounded-xl px-4 py-2.5 text-[14px] font-semibold transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.98]'
  const look = kind === 'primary' ? 'bg-cream text-ink hover:bg-peach' : 'border border-cream/15 bg-cream/[0.04] text-cream/85 hover:border-cream/30 hover:text-cream'
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`${base} ${look} ${className}`} {...rest}>
      {children}
    </button>
  )
}

/** "+2 Emotional ●" after an activity in Learn mode; nothing in Story mode. */
export function RewardNote({ reward }: { reward: Reward | null }) {
  if (!reward || reward.kind === 'story') return null
  if (reward.kind === 'today') return <div className="mt-2 text-[12px] text-cream/45">Already counted today. Enjoy it anyway.</div>
  const parts = (Object.keys(reward.delta) as (keyof LifeMeters)[]).filter((k) => reward.delta[k])
  return (
    <div className="reward-float mt-2 flex flex-wrap gap-1.5" data-reward>
      {parts.map((k) => (
        <span key={k} className="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-bold" style={{ background: `${METER_STYLE[k].color}22`, color: METER_STYLE[k].color }}>
          {METER_STYLE[k].glyph} {METER_STYLE[k].label} +{reward.delta[k]}
        </span>
      ))}
    </div>
  )
}

export function Bar({ value, color }: { value: number; color: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-cream/10">
      <div className="h-full rounded-full transition-[width] duration-200 ease-out" style={{ width: `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`, background: color }} />
    </div>
  )
}

/** A small "pretend money" footnote for shops. */
export function JustForFun({ text = 'Just for fun: nothing is charged.' }: { text?: string }) {
  return (
    <div className="mt-3 flex items-center gap-1.5 text-[11.5px] text-cream/40">
      <Icon name="info" className="h-3.5 w-3.5" />
      {text}
    </div>
  )
}

/** Deterministic little random numbers (seats taken, prices), stable for a place and a day. */
export function seeded(seed: string) {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507)
    h = Math.imul(h ^ (h >>> 13), 3266489909)
    h ^= h >>> 16
    return (h >>> 0) / 4294967296
  }
}
