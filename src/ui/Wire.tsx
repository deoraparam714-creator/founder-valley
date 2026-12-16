import { useEffect } from 'react'
import { useGame } from '../game/store'
import { DeltaChips } from './VenueModal'

/** Market-event toast: the outside world reaching into your company. */
export function Wire() {
  const wire = useGame((s) => s.wire)
  const dismiss = useGame((s) => s.dismissWire)
  useEffect(() => {
    if (!wire) return
    const t = setTimeout(dismiss, 9000)
    return () => clearTimeout(t)
  }, [wire, dismiss])
  if (!wire) return null
  const d = wire.event.resourceDelta
  return (
    <div key={wire.id} className="anim-slide-in absolute right-5 bottom-20 z-40 w-[380px]">
      <div className="glass overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between bg-coral px-4 py-1.5 font-mono text-[10px] font-bold tracking-[0.25em] text-ink">
          <span>● MARKET WIRE</span>
          <span className="opacity-60">{wire.source === 'gemini' ? 'LIVE' : 'BREAKING'}</span>
        </div>
        <div className="p-4">
          <div className="font-display text-[19px] leading-tight font-bold">{wire.event.headline}</div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-cream/75">{wire.event.body}</p>
          <div className="mt-3 flex items-center justify-between gap-2">
            <DeltaChips delta={d} />
            <button onClick={dismiss} className="shrink-0 text-[11px] text-cream/50 hover:text-cream">
              Dismiss
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
