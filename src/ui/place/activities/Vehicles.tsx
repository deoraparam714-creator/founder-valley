/** Truck rentals (where to rent), the garage (a tune-up checklist) and the fuel station (hold to fill). */
import { useEffect, useRef, useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { Icon } from '../icons'
import { reward, type Reward } from '../visit'
import { ActivityTitle, Btn, JustForFun, RewardNote } from './kit'
import { RENT_CARDS, TUNE_UP } from './data'

export function RentActivity({ place }: { place: PlaceDef }) {
  return (
    <div data-activity="rent">
      <ActivityTitle icon="truck" title="What you can rent" sub="Pay by the hour, keys at the yard." color={place.color} />
      <div className="space-y-2">
        {RENT_CARDS.map((c, i) => (
          <div key={c.title} className="anim-fade-up flex gap-3 rounded-2xl border border-cream/10 bg-cream/[0.03] p-3" style={{ animationDelay: `${i * 0.06}s` }}>
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl" style={{ background: `${place.color}22`, color: place.color }}>
              <Icon name={c.icon} className="h-5 w-5" />
            </span>
            <div>
              <div className="text-[14px] font-semibold">{c.title}</div>
              <div className="mt-0.5 text-[12.5px] leading-snug text-cream/60">{c.body}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function TuneUpActivity({ place }: { place: PlaceDef }) {
  const [done, setDone] = useState<number[]>([])
  const [busy, setBusy] = useState<number | null>(null)
  const [got, setGot] = useState<Reward | null>(null)
  const t = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => void (t.current && clearTimeout(t.current)), [])

  const check = (i: number) => {
    if (busy !== null || done.includes(i)) return
    setBusy(i)
    t.current = setTimeout(() => {
      setBusy(null)
      const next = [...done, i]
      setDone(next)
      if (next.length === TUNE_UP.length) setGot(reward(`tune:${place.id}`, { functional: 1, emotional: 1 }))
    }, 750)
  }

  return (
    <div data-activity="tuneup">
      <ActivityTitle icon="wrench" title="Free safety check" sub="Babu checks your ride. Tap each item." color={place.color} />
      <div className="space-y-1.5">
        {TUNE_UP.map((it, i) => {
          const ok = done.includes(i)
          return (
            <button
              key={it.name}
              type="button"
              onClick={() => check(i)}
              data-tune={it.name}
              className={`flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition-colors ${ok ? 'border-good/30 bg-good/10' : 'border-cream/10 bg-cream/[0.03] hover:border-cream/25'}`}
            >
              <span className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${ok ? 'bg-good text-ink' : 'bg-cream/10 text-cream/70'}`}>
                {busy === i ? <Icon name="wrench" className="spin-slow h-4 w-4" /> : ok ? <Icon name="check" className="h-4 w-4" strokeWidth={3} /> : <Icon name="wrench" className="h-4 w-4" />}
              </span>
              <span className="flex-1 text-[13.5px] font-semibold">{it.name}</span>
              <span className={`text-[12px] ${ok ? 'text-good' : 'text-cream/40'}`}>{ok ? it.done : busy === i ? 'Checking…' : 'Tap to check'}</span>
            </button>
          )
        })}
      </div>
      {done.length === TUNE_UP.length && <div className="anim-fade-up mt-3 font-display text-[17px] font-bold">All good. Ride safe, helmet on!</div>}
      <RewardNote reward={got} />
    </div>
  )
}

const TANK = 12 // litres

export function FuelActivity({ place }: { place: PlaceDef }) {
  const [litres, setLitres] = useState(0)
  const [state, setState] = useState<'idle' | 'filling' | 'done'>('idle')
  const [got, setGot] = useState<Reward | null>(null)
  const raf = useRef(0)
  const holding = useRef(false)
  const l = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const stop = () => {
    if (!holding.current) return
    holding.current = false
    cancelAnimationFrame(raf.current)
    if (l.current > 0.5) {
      setState('done')
      const close = Math.abs(TANK - l.current) < 0.4
      setGot(reward(`fuel:${place.id}`, close ? { emotional: 2 } : { emotional: 1 }))
    } else setState('idle')
  }
  const hold = () => {
    if (state === 'done') return
    holding.current = true
    setState('filling')
    let last = performance.now()
    const loop = () => {
      const now = performance.now()
      // speeds up a little, like a real nozzle
      l.current = Math.min(TANK + 0.6, l.current + ((now - last) / 1000) * (2.2 + l.current * 0.12))
      last = now
      setLitres(l.current)
      if (l.current >= TANK + 0.6) {
        stop()
        return
      }
      raf.current = requestAnimationFrame(loop)
    }
    raf.current = requestAnimationFrame(loop)
  }
  const reset = () => {
    l.current = 0
    setLitres(0)
    setState('idle')
    setGot(null)
  }

  const full = Math.min(1, litres / TANK)
  const spill = litres > TANK
  return (
    <div data-activity="fuel">
      <ActivityTitle icon="fuel" title="Fill it to the brim" sub="Hold the nozzle. Stop right at FULL, don't spill." color={place.color} />
      <div className="flex items-center gap-4">
        <div className="relative h-[150px] w-[70px] overflow-hidden rounded-2xl border-2 border-cream/25 bg-ink/60">
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-gold to-coral" style={{ height: `${full * 100}%` }} />
          <div className="absolute inset-x-0 top-[8%] border-t-2 border-dashed border-cream/70" />
          <span className="absolute top-[1%] right-1 font-mono text-[8px] font-bold text-cream/80">FULL</span>
          {spill && <div className="absolute inset-x-0 top-0 h-2 animate-pulse bg-bad" />}
        </div>
        <div className="flex-1">
          <div className="font-mono text-[28px] font-bold">{Math.min(litres, TANK).toFixed(2)} L</div>
          <div className="font-mono text-[12px] text-cream/55">₹{Math.round(Math.min(litres, TANK) * 102)} (pretend)</div>
          <div className="mt-1 h-5 text-[12.5px]">
            {state === 'done' && (spill ? <span className="text-bad">Oops, a little spill. Wipe it!</span> : Math.abs(TANK - litres) < 0.4 ? <span className="text-good">Perfect, right at the brim.</span> : <span className="text-cream/60">Good enough for today.</span>)}
          </div>
          {state !== 'done' ? (
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                hold()
              }}
              onPointerUp={stop}
              onPointerLeave={stop}
              onPointerCancel={stop}
              onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && !e.repeat && (e.preventDefault(), hold())}
              onKeyUp={(e) => (e.key === ' ' || e.key === 'Enter') && stop()}
              onContextMenu={(e) => e.preventDefault()}
              data-fuel-hold
              className="mt-2 flex h-14 w-full touch-none items-center justify-center gap-2 rounded-2xl bg-cream text-[15px] font-bold text-ink select-none active:scale-[0.98]"
            >
              <Icon name="fuel" className="h-5 w-5" /> {state === 'filling' ? 'Filling…' : 'Hold to fill'}
            </button>
          ) : (
            <Btn kind="ghost" onClick={reset} className="mt-2">
              Another vehicle
            </Btn>
          )}
        </div>
      </div>
      <RewardNote reward={got} />
      <JustForFun />
    </div>
  )
}
