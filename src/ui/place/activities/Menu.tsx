/** Order at a café, stall, restaurant, bakery, canteen (or a service at the salon, dinner at home). */
import { useEffect, useRef, useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { liveChatOn, say, useLive } from '../../../live/client'
import { Icon } from '../icons'
import { keeperSays, reward, type Reward } from '../visit'
import { ActivityTitle, Bar, Btn, RewardNote } from './kit'
import type { Menu } from './data'

type Phase = 'pick' | 'making' | 'served'
const MAKE_MS = 3600
const MAX_ITEMS = 3

export function MenuActivity({ place, menu }: { place: PlaceDef; menu: Menu }) {
  const [picked, setPicked] = useState<number[]>([])
  const [phase, setPhase] = useState<Phase>('pick')
  const [progress, setProgress] = useState(0)
  const [got, setGot] = useState<Reward | null>(null)
  const timer = useRef<ReturnType<typeof setInterval> | null>(null)
  // a live player at the counter gets your order in the room chat (and the AI keeper stays quiet)
  const liveKeeper = useLive((s) => (liveChatOn(s) && s.room?.keeper && s.room.keeper.id !== s.me?.id ? s.room.keeper : null))
  const keeperIsMe = useLive((s) => !!s.room?.keeper && s.room.keeper.id === s.me?.id)

  useEffect(() => () => void (timer.current && clearInterval(timer.current)), [])

  const toggle = (i: number) => {
    if (phase !== 'pick') return
    setPicked((p) => (p.includes(i) ? p.filter((x) => x !== i) : p.length >= MAX_ITEMS ? p : [...p, i]))
  }

  const names = (list: number[]) => {
    const n = list.map((i) => menu.items[i].name)
    return n.length <= 1 ? (n[0] ?? '') : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`
  }

  const order = () => {
    if (!picked.length) return
    const what = names(picked)
    if (liveKeeper) void say(`${menu.verb === 'Book' ? 'Booking' : 'Order'}: ${what}`)
    else if (!keeperIsMe) keeperSays(menu.ordered.replace('{items}', what.charAt(0).toUpperCase() + what.slice(1)))
    setPhase('making')
    setProgress(0)
    const start = performance.now()
    timer.current = setInterval(() => {
      const p = Math.min(1, (performance.now() - start) / MAKE_MS)
      setProgress(p)
      if (p >= 1) {
        clearInterval(timer.current!)
        timer.current = null
        setPhase('served')
        if (!liveKeeper && !keeperIsMe) keeperSays(menu.served)
        setGot(reward(`menu:${place.id}`, menu.reward))
      }
    }, 90)
  }

  const again = () => {
    setPicked([])
    setPhase('pick')
    setProgress(0)
    setGot(null)
  }

  const step = menu.steps[Math.min(menu.steps.length - 1, Math.floor(progress * menu.steps.length))]
  const drink = menu.items[picked[0] ?? 0]?.icon === 'glass' || menu.items[picked[0] ?? 0]?.icon === 'cup'

  return (
    <div data-activity="menu">
      <ActivityTitle icon={menu.items[0].icon} title={menu.title} sub={menu.sub} color={place.color} />

      {phase === 'pick' && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {menu.items.map((it, i) => {
              const on = picked.includes(i)
              return (
                <button
                  key={it.name}
                  type="button"
                  onClick={() => toggle(i)}
                  data-menu-item={it.name}
                  aria-pressed={on}
                  className={`relative flex flex-col items-start rounded-2xl border p-3 text-left transition-all duration-150 active:scale-[0.97] ${
                    on ? 'border-transparent bg-cream text-ink shadow-[0_12px_30px_-14px_rgba(255,138,91,0.8)]' : 'border-cream/12 bg-cream/[0.04] text-cream hover:border-cream/25'
                  }`}
                >
                  <span className={`grid h-9 w-9 place-items-center rounded-xl ${on ? 'bg-ink text-cream' : ''}`} style={on ? undefined : { background: `${place.color}22`, color: place.color }}>
                    <Icon name={it.icon} className="h-[18px] w-[18px]" />
                  </span>
                  <span className="mt-2 text-[14px] leading-tight font-semibold">{it.name}</span>
                  <span className={`mt-0.5 text-[11.5px] leading-snug ${on ? 'text-ink/60' : 'text-cream/50'}`}>{it.note}</span>
                  {it.price && <span className={`mt-1.5 font-mono text-[11px] font-bold ${on ? 'text-ink/70' : 'text-cream/60'}`}>{it.price}</span>}
                  {on && (
                    <span className="absolute top-2 right-2 grid h-5 w-5 place-items-center rounded-full bg-good text-ink">
                      <Icon name="check" className="h-3 w-3" strokeWidth={3} />
                    </span>
                  )}
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-[12.5px] text-cream/55">{picked.length ? `${picked.length} picked${picked.length >= MAX_ITEMS ? ' (that is plenty)' : ''}` : 'Nothing picked yet'}</span>
            <Btn onClick={order} disabled={!picked.length} data-menu-order>
              {menu.verb}
            </Btn>
          </div>
          {liveKeeper && <div className="mt-2 text-[12px] text-good/80">Your order goes to {liveKeeper.n} at the counter.</div>}
        </>
      )}

      {phase === 'making' && (
        <div className="flex flex-col items-center py-2" data-menu-making>
          {menu.verb === 'Book' ? <Scissors /> : drink ? <Vessel fill={progress} color={place.color} /> : <Pan progress={progress} color={place.color} />}
          <div className="mt-3 w-full max-w-[260px]">
            <Bar value={progress} color={place.color} />
          </div>
          <div className="mt-2 text-[13px] text-cream/70">{step}…</div>
        </div>
      )}

      {phase === 'served' && (
        <div className="flex flex-col items-center py-2 text-center" data-menu-served>
          <div className="relative flex h-[120px] w-[220px] items-end justify-center">
            <svg viewBox="0 0 220 40" className="absolute bottom-0 h-10 w-[220px]" aria-hidden="true">
              <ellipse cx="110" cy="22" rx="104" ry="14" fill="rgba(255,244,230,0.12)" />
              <ellipse cx="110" cy="19" rx="96" ry="10" fill="rgba(255,244,230,0.08)" />
            </svg>
            <div className="relative mb-4 flex gap-3">
              {picked.map((i, k) => (
                <span key={i} className="served-in grid h-14 w-14 place-items-center rounded-2xl bg-cream text-ink shadow-lg" style={{ animationDelay: `${k * 0.14}s` }}>
                  <Icon name={menu.items[i].icon} className="h-7 w-7" />
                </span>
              ))}
            </div>
          </div>
          <div className="mt-1 font-display text-[18px] font-bold">{menu.verb === 'Book' ? 'All done.' : 'Served!'}</div>
          <div className="text-[13px] text-cream/60">{names(picked)}</div>
          <RewardNote reward={got} />
          <Btn kind="ghost" onClick={again} className="mt-4" data-menu-again>
            {menu.verb === 'Book' ? 'Book something else' : 'Order something else'}
          </Btn>
        </div>
      )}
    </div>
  )
}

/** A glass filling up, steam on top. */
function Vessel({ fill, color }: { fill: number; color: string }) {
  const h = 70 * fill
  return (
    <svg viewBox="0 0 120 120" className="h-[120px] w-[120px]" aria-hidden="true">
      <defs>
        <clipPath id="vessel-clip">
          <path d="M34 30h52l-6 76a6 6 0 0 1-6 5H46a6 6 0 0 1-6-5z" />
        </clipPath>
      </defs>
      <g clipPath="url(#vessel-clip)">
        <rect x="30" y={106 - h} width="60" height={h + 6} fill={color} opacity="0.85" />
        <rect x="30" y={106 - h} width="60" height="5" fill="#fff4e6" opacity="0.35" />
      </g>
      <path d="M34 30h52l-6 76a6 6 0 0 1-6 5H46a6 6 0 0 1-6-5z" fill="none" stroke="#fff4e6" strokeOpacity="0.7" strokeWidth="3" strokeLinejoin="round" />
      {fill > 0.35 &&
        [44, 60, 76].map((x) => <path key={x} className="steam" d={`M${x} 24c-4-5 4-8 0-13`} fill="none" stroke="#fff4e6" strokeOpacity="0.6" strokeWidth="3" strokeLinecap="round" />)}
    </svg>
  )
}

/** A pan on the flame, the food growing. */
function Pan({ progress, color }: { progress: number; color: string }) {
  return (
    <svg viewBox="0 0 140 120" className="h-[120px] w-[140px]" aria-hidden="true">
      {[52, 70, 88].map((x) => (
        <path key={x} className="steam" d={`M${x} 46c-4-5 4-8 0-13`} fill="none" stroke="#fff4e6" strokeOpacity="0.55" strokeWidth="3" strokeLinecap="round" />
      ))}
      <ellipse cx="70" cy="74" rx={20 + 26 * progress} ry={6 + 8 * progress} fill={color} opacity="0.9" />
      <path d="M18 72h104a8 8 0 0 1-8 10H26a8 8 0 0 1-8-10z" fill="#fff4e6" opacity="0.85" />
      <path d="M122 76h12" stroke="#fff4e6" strokeOpacity="0.85" strokeWidth="5" strokeLinecap="round" />
      {[40, 56, 70, 84, 100].map((x, i) => (
        <path key={x} d={`M${x} 102c-5-6 0-9 0-14 0 5 5 8 0 14z`} fill={i % 2 ? '#ffd166' : '#ff8a5b'} className="steam" style={{ animationDuration: `${0.9 + i * 0.13}s` }} />
      ))}
    </svg>
  )
}

function Scissors() {
  return (
    <div className="wiggle grid h-[110px] w-[110px] place-items-center rounded-full bg-cream/[0.06] text-cream">
      <Icon name="scissors" className="h-14 w-14" strokeWidth={1.6} />
    </div>
  )
}
