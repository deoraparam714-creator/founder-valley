import { useEffect, useState } from 'react'
import { VENUE_CARDS } from '../game/cards'
import { TIERS } from '../game/life'
import { useGame } from '../game/store'
import { VENUES } from '../game/venues'
import { DOORS, HOME_DOOR } from '../world/layout'
import { goTo, player } from '../world/playerState'

/**
 * One-tap travel: the founder walks themselves to the door (you still see the street).
 * Mostly for tablets and phones, where steering a joystick across the whole block is a chore.
 */
const SHORT: Record<string, string> = { vc: 'Kaveri Ridge' }
/** Phone labels: four buttons have to fit across a portrait screen. */
const TINY: Record<string, string> = { home: 'Home', coffee: 'Kaapi', cowork: 'Jugaad', vc: 'Kaveri' }
const HOME = { venue: 'home' as const, ...HOME_DOOR }

export function GoToBar({ touch }: { touch: boolean }) {
  const [x, setX] = useState(player.pos.x)
  const [target, setTarget] = useState<string | null>(null)
  const seen = useGame((s) => s.seen)
  const mrr = useGame((s) => s.stats.mrr)
  const runway = useGame((s) => s.stats.runway)
  const chapter = useGame((s) => s.chapter)
  const time = useGame((s) => s.life.time)
  const tier = useGame((s) => s.life.tier)
  const canEnter = useGame((s) => s.canEnter)
  const left = (v: 'coffee' | 'cowork' | 'vc') => VENUE_CARDS(v, chapter).filter((c) => !seen.includes(c.id)).length
  const streetDone = left('coffee') + left('cowork') === 0
  const evening = time === 'evening'
  // nudge toward the pitch when the numbers (or the clock) say it's time
  const pitchNow = chapter === 1 && !evening && (mrr >= 4 || runway < 3 || streetDone)
  const homeOpen = canEnter('home') === true
  const ride = TIERS[tier].ride
  useEffect(() => {
    const id = setInterval(() => {
      setX(player.pos.x)
      setTarget(player.auto?.venue ?? null)
    }, 200)
    return () => clearInterval(id)
  }, [])

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-3 z-20 flex flex-col items-center gap-2 px-3 md:bottom-5">
      <div className="pointer-events-auto flex max-w-full gap-1.5 rounded-2xl glass p-1.5">
        {[HOME, ...DOORS].map((d) => {
          const isHome = d.venue === 'home'
          const v = isHome ? { name: 'Home', color: '#9ae6b4' } : VENUES[d.venue as keyof typeof VENUES]
          const dx = d.x - x
          const here = Math.abs(dx) < 2.5
          const going = target === d.venue
          const isVC = d.venue === 'vc'
          const n = isHome ? 0 : left(d.venue as 'coffee' | 'cowork' | 'vc')
          const sub = isHome
            ? evening
              ? ride === 'bus' ? 'walk home' : 'ride home'
              : homeOpen ? 'day off' : 'later'
            : evening
              ? 'closed'
              : isVC && chapter === 1
                ? pitchNow ? 'pitch now' : 'pitch'
                : n ? `${n} left` : 'done'
          const glow = !going && ((isVC && pitchNow) || (isHome && evening))
          const dim = !going && (isHome ? !homeOpen : evening || (!(isVC && chapter === 1) && n === 0))
          return (
            <button
              key={d.venue}
              data-goto={d.venue}
              onClick={() => {
                goTo(d.venue, d)
                setTarget(d.venue)
              }}
              className={`flex min-w-0 items-center gap-1.5 rounded-xl px-2.5 py-2 text-left md:px-3 text-[12.5px] font-semibold transition-colors md:text-[13px] ${
                going ? 'bg-cream text-ink' : 'bg-cream/[0.06] text-cream hover:bg-cream/15'
              } ${glow ? 'ring-2 ring-gold shadow-[0_0_24px_rgba(255,209,102,0.45)]' : ''} ${dim ? 'opacity-45' : ''}`}
            >
              <span className="font-mono text-[13px]" style={{ color: going ? undefined : v.color }}>
                {here ? '↑' : dx < 0 ? '←' : '→'}
              </span>
              <span className="min-w-0 leading-tight">
                <span className="block truncate compact:hidden">{SHORT[d.venue] ?? v.name}</span>
                <span className="hidden truncate compact:block">{TINY[d.venue]}</span>
                <span className={`block font-mono text-[9.5px] tracking-[0.1em] uppercase ${going ? 'text-ink/60' : glow ? 'text-gold' : 'text-cream/50'}`}>{sub}</span>
              </span>
            </button>
          )
        })}
      </div>
      <div className="text-center text-[11px] text-cream/60 [text-shadow:0_1px_6px_rgba(27,21,48,0.9)]">
        {evening
          ? 'The day is done. Head home.'
          : touch
            ? 'Drag anywhere to walk, or tap a place to go there'
            : 'W A S D to walk, Shift to hurry, V to switch camera, or click a place'}
      </div>
    </div>
  )
}
