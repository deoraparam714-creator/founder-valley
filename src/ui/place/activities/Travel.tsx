/** Metro line map and bus departures: pick a destination, ride, arrive at its door. */
import { useEffect, useRef, useState } from 'react'
import { METRO_STATIONS, PLACE_BY_ID, type PlaceDef } from '../../../game/places'
import { useGame } from '../../../game/store'
import { PLACE_GEO_BY_ID, sideHeading } from '../../../world/city/plan'
import { useFx } from '../../../world/Player'
import { teleport } from '../../../world/playerState'
import { Icon } from '../icons'
import { ActivityTitle, Btn } from './kit'
import { BUS_ROUTES, METRO_NAMES } from './data'

/** Fade out, stand at the destination's door facing the street, close the panel, fade in. */
export function travelTo(placeId: string, toast: string) {
  const geo = PLACE_GEO_BY_ID[placeId]
  if (!geo) return
  useFx.getState().setFade(true)
  setTimeout(() => {
    const h = sideHeading(geo.face)
    // a couple of metres out from the door, so walk-in doors don't swallow you on arrival
    teleport(geo.x + Math.sin(h) * 2.2, geo.z + Math.cos(h) * 2.2, h)
    const g = useGame.getState()
    g.closePlace()
    g.showToast(toast)
    setTimeout(() => useFx.getState().setFade(false), 260)
  }, 460)
}

const RIDE_MS = 1500
const LINE = '#9f7aea'

export function MetroActivity({ place }: { place: PlaceDef }) {
  const here = METRO_STATIONS.indexOf(place.id as (typeof METRO_STATIONS)[number])
  const [pick, setPick] = useState<number | null>(null)
  const [riding, setRiding] = useState(false)
  const t = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => void (t.current && clearTimeout(t.current)), [])

  const xs = [40, 140, 220, 320] // west to east, roughly to scale
  const stops = pick === null ? 0 : Math.abs(pick - here)
  const ride = () => {
    if (pick === null || riding) return
    setRiding(true)
    const to = METRO_STATIONS[pick]
    t.current = setTimeout(() => travelTo(to, `Metro: you are at ${METRO_NAMES[to]}.`), RIDE_MS)
  }
  const trainX = riding && pick !== null ? xs[pick] : xs[Math.max(0, here)]

  return (
    <div data-activity="metro">
      <ActivityTitle icon="train" title="Purple Line" sub="Tap a station, then board. Trains every few minutes." color={LINE} />
      <div className="rounded-2xl border border-cream/10 bg-ink/50 p-3">
        <svg viewBox="0 0 360 110" className="w-full" role="group" aria-label="Metro line map">
          <line x1="20" y1="52" x2="340" y2="52" stroke={LINE} strokeWidth="7" strokeLinecap="round" />
          <line x1="20" y1="52" x2="340" y2="52" stroke="#fff4e6" strokeOpacity="0.25" strokeWidth="1.5" strokeDasharray="2 6" />
          {METRO_STATIONS.map((id, i) => {
            const isHere = i === here
            const on = i === pick
            return (
              <g
                key={id}
                role="button"
                tabIndex={isHere ? -1 : 0}
                aria-label={isHere ? `${METRO_NAMES[id]} (you are here)` : `Go to ${METRO_NAMES[id]}`}
                data-station={id}
                onClick={() => !isHere && !riding && setPick(i)}
                onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && !isHere && !riding && setPick(i)}
                className={isHere ? '' : 'cursor-pointer'}
              >
                <circle cx={xs[i]} cy="52" r="22" fill="transparent" />
                <circle cx={xs[i]} cy="52" r={on ? 11 : 9} fill={isHere ? '#fff4e6' : on ? '#ffd166' : '#1b1530'} stroke={isHere ? LINE : on ? '#ffd166' : '#fff4e6'} strokeWidth="3.5" />
                <text x={xs[i]} y="92" textAnchor="middle" fontSize="12.5" fontWeight={on || isHere ? 700 : 500} fill={on ? '#ffd166' : '#fff4e6'} fillOpacity={on || isHere ? 1 : 0.75}>
                  {METRO_NAMES[id]}
                </text>
                {isHere && (
                  <text x={xs[i]} y="22" textAnchor="middle" fontSize="10" fontWeight="700" fill="#4fd1c5" letterSpacing="1.2">
                    YOU ARE HERE
                  </text>
                )}
              </g>
            )
          })}
          {/* the train */}
          <g style={{ transform: `translateX(${trainX - 20}px)`, transition: riding ? `transform ${RIDE_MS}ms cubic-bezier(0.5,0,0.4,1)` : 'none' }}>
            <rect x="6" y="44" width="28" height="16" rx="5" fill="#fff4e6" />
            <rect x="10" y="47" width="7" height="5" rx="1.5" fill={LINE} />
            <rect x="21" y="47" width="7" height="5" rx="1.5" fill={LINE} />
          </g>
        </svg>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-[12.5px] text-cream/60">
          {pick === null ? 'Where to?' : `${stops} stop${stops === 1 ? '' : 's'} · about ${stops * 2 + 1} min · token ₹${20 + stops * 10}`}
        </span>
        <Btn onClick={ride} disabled={pick === null || riding} data-board>
          {riding ? 'Riding…' : 'Board'}
        </Btn>
      </div>
    </div>
  )
}

export function BusActivity() {
  const [pick, setPick] = useState<number | null>(null)
  const [riding, setRiding] = useState(false)
  const t = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => void (t.current && clearTimeout(t.current)), [])
  const routes = BUS_ROUTES.filter((r) => PLACE_GEO_BY_ID[r.to] && PLACE_BY_ID[r.to])

  const ride = () => {
    if (pick === null || riding) return
    const r = routes[pick]
    setRiding(true)
    t.current = setTimeout(() => travelTo(r.to, `Bus ${r.route}: you are in ${r.label}.`), RIDE_MS)
  }

  return (
    <div data-activity="bus">
      <ActivityTitle icon="bus" title="Departures" sub="Pick a bus. The conductor has change, mostly." color="#ffd166" />
      <div className="overflow-hidden rounded-2xl border border-cream/10 bg-[#120d22] font-mono">
        <div className="flex items-center justify-between border-b border-cream/10 px-3 py-2 text-[10px] font-bold tracking-[0.22em] text-[#ffb347]">
          <span>ROUTE · TO</span>
          <span>DUE</span>
        </div>
        {routes.map((r, i) => (
          <button
            key={r.route}
            type="button"
            onClick={() => !riding && setPick(i)}
            data-route={r.to}
            aria-pressed={pick === i}
            className={`flex w-full items-center gap-3 px-3 py-2 text-left transition-colors ${pick === i ? 'bg-[#ffb347]/15' : 'hover:bg-cream/[0.04]'}`}
          >
            <span className="w-10 shrink-0 rounded bg-[#ffb347] px-1 text-center text-[12px] font-bold text-ink">{r.route}</span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-bold text-[#ffd8a8]">{r.label.toUpperCase()}</span>
              <span className="block truncate text-[10.5px] text-[#ffd8a8]/50">via {r.via}</span>
            </span>
            <span className="text-[12px] font-bold text-[#ffb347]">{r.eta} min</span>
          </button>
        ))}
      </div>
      <div className="relative mt-3 h-8 overflow-hidden rounded-xl bg-cream/[0.04]">
        <div
          className="absolute top-1 text-[#ffd166]"
          style={{ left: riding ? 'calc(100% + 30px)' : '6px', transition: riding ? `left ${RIDE_MS}ms cubic-bezier(0.5,0,0.4,1)` : 'none' }}
        >
          <Icon name="bus" className="h-6 w-6" />
        </div>
        <div className="absolute inset-x-0 bottom-1.5 border-b border-dashed border-cream/15" />
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <span className="text-[12.5px] text-cream/60">{pick === null ? 'Where to?' : `Bus ${routes[pick].route} to ${routes[pick].label}`}</span>
        <Btn onClick={ride} disabled={pick === null || riding} data-board>
          {riding ? 'On the bus…' : 'Board'}
        </Btn>
      </div>
    </div>
  )
}
