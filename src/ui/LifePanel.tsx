import { useEffect, useRef, useState } from 'react'
import { TIERS, type LifeMeters } from '../game/life'
import { useGame } from '../game/store'
import { useGraphics } from '../world/graphics'
import { usePOV } from '../world/pov'

export const METERS: { k: keyof LifeMeters; label: string; hint: string; color: string; icon: string }[] = [
  { k: 'social', label: 'Social', hint: 'Status, family, friends, reputation', color: '#ffd166', icon: '◆' },
  { k: 'functional', label: 'Functional', hint: 'Health, energy, getting things done', color: '#7ee2a8', icon: '▲' },
  { k: 'emotional', label: 'Emotional', hint: 'Stress, confidence, happiness', color: '#ff8fab', icon: '●' },
]

function Meter({ k, label, hint, color, icon }: (typeof METERS)[number]) {
  const value = useGame((s) => s.life[k])
  const pulse = useGame((s) => s.lifePulse)
  const [float, setFloat] = useState<null | { id: number; d: number }>(null)
  const seen = useRef(pulse.id)
  useEffect(() => {
    if (pulse.id === seen.current) return
    seen.current = pulse.id
    const d = pulse.delta[k]
    if (!d) return
    setFloat({ id: pulse.id, d })
    const t = setTimeout(() => setFloat(null), 2200)
    return () => clearTimeout(t)
  }, [pulse, k])
  const low = value < 25
  return (
    <div className="relative flex items-center gap-2" title={`${label}: ${hint}`}>
      <span className="w-3 text-center text-[10px]" style={{ color }}>
        {icon}
      </span>
      <span className="w-[62px] font-mono text-[9.5px] font-bold tracking-[0.12em] text-cream/60 uppercase compact:hidden">{label}</span>
      <span className="h-[5px] w-20 overflow-hidden rounded-full bg-cream/10 compact:w-14 md:w-24">
        <span
          className={`block h-full rounded-full transition-[width] duration-700 ${low ? 'anim-pulse-red' : ''}`}
          style={{ width: `${Math.max(2, value)}%`, background: low ? '#ff6b6b' : color }}
        />
      </span>
      <span className={`w-6 text-right font-mono text-[11px] font-bold tabular-nums ${low ? 'text-bad' : 'text-cream/85'}`}>{Math.round(value)}</span>
      {float && (
        <span
          key={float.id}
          className={`delta-float pointer-events-none absolute top-0 -right-9 rounded-md px-1 font-mono text-[11px] font-bold ${float.d > 0 ? 'bg-good text-ink' : 'bg-bad text-ink'}`}
        >
          {float.d > 0 ? '+' : ''}
          {float.d}
        </span>
      )}
    </div>
  )
}

/** The founder's own life: three meters and the lifestyle you've reached. */
export function LifePanel() {
  const tier = useGame((s) => s.life.tier)
  const smokes = useGame((s) => s.life.smokes)
  const t = TIERS[tier]
  return (
    <div className="glass pointer-events-auto anim-fade-up rounded-xl px-3 py-2 compact:px-2.5 compact:py-1.5">
      <div className="mb-1 flex items-center justify-between gap-3">
        <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-gold">
          YOUR LIFE<span className="ml-1.5 hidden text-cream/50 compact:inline">· {t.name.toUpperCase()}</span>
        </span>
        <span className="font-mono text-[9.5px] tracking-[0.1em] text-cream/55 uppercase compact:hidden" title={`${t.outfitLabel} · ${t.phone} · ${t.rideLabel} · ${t.homeLabel}`}>
          {t.name} · {t.rideLabel}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        {METERS.map((m) => (
          <Meter key={m.k} {...m} />
        ))}
      </div>
      {smokes >= 3 && <div className="mt-1 text-[10.5px] text-bad/90">Smoking habit: −3 functional every night</div>}
    </div>
  )
}

export function POVToggle() {
  const pov = usePOV((s) => s.pov)
  const toggle = usePOV((s) => s.toggle)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyV' && !(e.target instanceof HTMLInputElement)) toggle()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [toggle])
  return (
    <button
      onClick={toggle}
      data-pov={pov}
      className="glass pointer-events-auto flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.15em] text-cream/85 hover:bg-cream/15"
      title="Switch camera (V)"
    >
      <span className="text-[12px]">{pov === 'first' ? '◉' : '◎'}</span>
      <span className="compact:hidden">{pov === 'first' ? '1ST PERSON' : '3RD PERSON'}</span>
      <span className="hidden compact:inline">{pov === 'first' ? '1P' : '3P'}</span>
    </button>
  )
}

/** High = bloom, sharper shadows, full resolution. Low = faster on tablets and phones. */
export function GraphicsToggle() {
  const quality = useGraphics((s) => s.quality)
  const setQuality = useGraphics((s) => s.setQuality)
  return (
    <button
      onClick={() => setQuality(quality === 'high' ? 'low' : 'high')}
      data-gfx={quality}
      className="glass pointer-events-auto flex min-h-9 items-center gap-1.5 rounded-full px-3 py-1.5 font-mono text-[10px] font-bold tracking-[0.15em] text-cream/85 hover:bg-cream/15"
      title="Graphics quality"
    >
      GFX<span className="compact:hidden">{quality === 'high' ? ' HIGH' : ' LOW'}</span>
      <span className="hidden compact:inline">{quality === 'high' ? 'HI' : 'LO'}</span>
    </button>
  )
}
