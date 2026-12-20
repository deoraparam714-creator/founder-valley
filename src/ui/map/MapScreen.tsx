import { useEffect, useMemo, useRef, useState } from 'react'
import { useNav } from '../../game/nav'
import { PLACES, type PlaceDef } from '../../game/places'
import { useGame } from '../../game/store'
import { CITY, PLACE_GEO_BY_ID, RENTALS } from '../../world/city/plan'
import { useFx } from '../../world/Player'
import { player, teleport } from '../../world/playerState'
import { useIsTouch } from '../touch'
import { baseMap, DISTRICT_LABELS, MAP_H, MAP_W, PLACE_ICON, SCALE, toMap } from './mapArt'

type View = { cx: number; cz: number; k: number } // centre (world) and css px per metre

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'food', label: 'Food & chai', kinds: ['cafe', 'chai', 'restaurant', 'bakery', 'juice', 'canteen'] },
  { id: 'travel', label: 'Travel', kinds: ['metro', 'busstand', 'trucks', 'petrol', 'garage'] },
  { id: 'work', label: 'Work & study', kinds: ['cowork', 'office', 'techpark', 'library', 'college', 'school', 'books', 'bank'] },
  { id: 'life', label: 'Life', kinds: ['home', 'mall', 'market', 'flowers', 'cinema', 'gym', 'supermarket', 'hospital', 'police', 'salon', 'garden', 'boatclub', 'stadium'] },
] as const

/** Where you stand when you arrive somewhere by auto: on the sidewalk, facing the door. */
export function arrivalPoint(id: string) {
  const g = PLACE_GEO_BY_ID[id]
  const out = g.face === 's' ? [0, 1] : g.face === 'n' ? [0, -1] : g.face === 'e' ? [1, 0] : [-1, 0]
  const back = g.solid ? 1.4 : 2
  return { x: g.x + out[0] * back, z: g.z + out[1] * back, heading: g.inHeading }
}

/** "Book an auto": a short fade, and you're there. */
export function fastTravel(id: string) {
  const a = arrivalPoint(id)
  const fx = useFx.getState()
  fx.setFade(true)
  setTimeout(() => {
    teleport(a.x, a.z, a.heading)
    setTimeout(() => fx.setFade(false), 120)
  }, 380)
}

/** The full city map: pan, zoom, filter, pick a place, set a waypoint or fast-travel. */
export function MapScreen() {
  const open = useNav((s) => s.mapOpen)
  const setOpen = useNav((s) => s.setMapOpen)
  if (!open) return null
  return <MapView onClose={() => setOpen(false)} />
}

function MapView({ onClose }: { onClose: () => void }) {
  const touch = useIsTouch()
  const wrap = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState({ w: 800, h: 600 })
  const [view, setView] = useState<View>(() => ({ cx: player.pos.x, cz: player.pos.z, k: touch ? 1.4 : 1.8 }))
  const [sel, setSel] = useState<PlaceDef | null>(null)
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all')
  const waypoint = useNav((s) => s.waypoint)
  const setWaypoint = useNav((s) => s.setWaypoint)
  const mode = useGame((s) => s.mode)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const drag = useRef<null | { x: number; y: number; moved: number; dist?: number; k?: number }>(null)

  useEffect(() => {
    const el = wrap.current!
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }))
    ro.observe(el)
    setBox({ w: el.clientWidth, h: el.clientHeight })
    const key = (e: KeyboardEvent) => {
      if (e.code === 'Escape' || e.code === 'KeyM') onClose()
    }
    window.addEventListener('keydown', key)
    return () => {
      ro.disconnect()
      window.removeEventListener('keydown', key)
    }
  }, [onClose])

  const minK = useMemo(() => Math.min(box.w / (CITY.x1 - CITY.x0), box.h / (CITY.z1 - CITY.z0)) * 0.95, [box])
  const clampView = (v: View): View => {
    const k = Math.max(minK, Math.min(6, v.k))
    return { k, cx: Math.max(CITY.x0, Math.min(CITY.x1, v.cx)), cz: Math.max(CITY.z0, Math.min(CITY.z1, v.cz)) }
  }
  const sx = (x: number) => box.w / 2 + (x - view.cx) * view.k
  const sy = (z: number) => box.h / 2 + (z - view.cz) * view.k

  // draw the base + route + founder
  useEffect(() => {
    const c = canvas.current!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = box.w * dpr
    c.height = box.h * dpr
    const g = c.getContext('2d')!
    let raf = 0
    const draw = () => {
      raf = requestAnimationFrame(draw)
      g.setTransform(dpr, 0, 0, dpr, 0, 0)
      g.fillStyle = '#151a17'
      g.fillRect(0, 0, box.w, box.h)
      const z = view.k / SCALE
      const o = toMap(view.cx, view.cz)
      g.save()
      g.translate(box.w / 2, box.h / 2)
      g.scale(z, z)
      g.translate(-o.x, -o.y)
      g.imageSmoothingQuality = 'high'
      g.drawImage(baseMap(), 0, 0, MAP_W, MAP_H)
      const nav = useNav.getState()
      if (nav.waypoint && nav.route.length > 1) {
        g.strokeStyle = '#ffd166'
        g.lineWidth = 4 / z
        g.lineJoin = 'round'
        g.beginPath()
        nav.route.forEach((q, i) => {
          const m = toMap(q.x, q.z)
          if (i === 0) g.moveTo(m.x, m.y)
          else g.lineTo(m.x, m.y)
        })
        g.stroke()
      }
      g.restore()
      // founder
      const px = box.w / 2 + (player.pos.x - view.cx) * view.k
      const py = box.h / 2 + (player.pos.z - view.cz) * view.k
      g.save()
      g.translate(px, py)
      g.rotate(Math.PI - player.heading)
      g.fillStyle = '#ff8a5b'
      g.strokeStyle = '#fff'
      g.lineWidth = 2
      g.beginPath()
      g.moveTo(0, -11)
      g.lineTo(8, 9)
      g.lineTo(0, 4)
      g.lineTo(-8, 9)
      g.closePath()
      g.fill()
      g.stroke()
      g.restore()
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [box, view])

  const onDown = (e: React.PointerEvent) => {
    ;(e.target as HTMLElement).setPointerCapture?.(e.pointerId)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()]
      drag.current = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, moved: 99, dist: Math.hypot(a.x - b.x, a.y - b.y), k: view.k }
    } else drag.current = { x: e.clientX, y: e.clientY, moved: 0 }
  }
  const onMove = (e: React.PointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !drag.current) return
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    const d = drag.current
    if (pointers.current.size === 2 && d.dist) {
      const [a, b] = [...pointers.current.values()]
      const nd = Math.hypot(a.x - b.x, a.y - b.y)
      setView((v) => clampView({ ...v, k: (d.k ?? v.k) * (nd / d.dist!) }))
      return
    }
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    d.moved += Math.abs(dx) + Math.abs(dy)
    d.x = e.clientX
    d.y = e.clientY
    setView((v) => clampView({ ...v, cx: v.cx - dx / v.k, cz: v.cz - dy / v.k }))
  }
  const onUp = (e: React.PointerEvent) => {
    pointers.current.delete(e.pointerId)
    if (pointers.current.size === 0) {
      if (drag.current && drag.current.moved < 6 && e.target === canvas.current) setSel(null)
      drag.current = null
    }
  }
  const onWheel = (e: React.WheelEvent) => {
    const f = Math.exp(-e.deltaY * 0.0015)
    const r = wrap.current!.getBoundingClientRect()
    const mx = e.clientX - r.left - box.w / 2
    const my = e.clientY - r.top - box.h / 2
    setView((v) => {
      const k = Math.max(minK, Math.min(6, v.k * f))
      // zoom about the cursor
      return clampView({ k, cx: v.cx + mx / v.k - mx / k, cz: v.cz + my / v.k - my / k })
    })
  }

  const visible = PLACES.filter((p) => {
    const f = FILTERS.find((x) => x.id === filter)!
    return !('kinds' in f) || (f.kinds as readonly string[]).includes(p.kind)
  })
  const iconSize = view.k > 1.2 ? 30 : 24

  const go = (p: PlaceDef) => {
    onClose()
    fastTravel(p.id)
  }
  const mark = (p: PlaceDef) => {
    const g = PLACE_GEO_BY_ID[p.id]
    setWaypoint({ x: g.x, z: g.z, label: p.name, place: p.id })
    onClose()
  }

  return (
    <div className="fixed inset-0 z-[45] flex flex-col bg-ink/80 backdrop-blur-sm" data-map-screen>
      <div className="flex flex-wrap items-center gap-2 px-3 pt-3 pb-2 md:flex-nowrap md:px-5 md:pt-4">
        <div className="mr-auto">
          <div className="font-mono text-[10px] font-bold tracking-[0.25em] text-gold">BENGALURU</div>
          <div className="font-display text-[22px] leading-tight font-black whitespace-nowrap md:text-[26px]">City map</div>
        </div>
        <div className="order-last flex w-full gap-1 overflow-x-auto rounded-full bg-cream/5 p-1 md:order-none md:w-auto md:max-w-[60vw]">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`shrink-0 rounded-full px-3 py-1.5 text-[12px] font-semibold ${filter === f.id ? 'bg-cream text-ink' : 'text-cream/70 hover:text-cream'}`}
            >
              {f.label}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="rounded-full bg-cream/10 px-4 py-2 text-[13px] font-semibold hover:bg-cream/20" data-map-close>
          Close {touch ? '' : '· M'}
        </button>
      </div>
      <div
        ref={wrap}
        className="relative mx-2 mb-2 flex-1 touch-none overflow-hidden rounded-2xl border border-cream/10 md:mx-5 md:mb-5"
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onWheel={onWheel}
      >
        <canvas ref={canvas} className="absolute inset-0 h-full w-full" />
        {/* district names */}
        {DISTRICT_LABELS.map((d) => (
          <div
            key={d.name}
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 font-mono text-[10px] font-bold tracking-[0.18em] whitespace-nowrap text-cream/45 uppercase"
            style={{ left: sx(d.x), top: sy(d.z) }}
          >
            {d.name}
          </div>
        ))}
        {/* rental stands */}
        {RENTALS.map((r) => (
          <div
            key={r.id}
            title={r.name}
            className="pointer-events-none absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-amber-300/90 text-[12px] shadow"
            style={{ left: sx((r.yard.x0 + r.yard.x1) / 2), top: sy((r.yard.z0 + r.yard.z1) / 2), width: 20, height: 20 }}
          >
            {r.spots.some((s) => s.kind === 'truck') ? '🚚' : '🛵'}
          </div>
        ))}
        {/* places */}
        {visible.map((p) => {
          const g = PLACE_GEO_BY_ID[p.id]
          const active = sel?.id === p.id
          const isWp = waypoint?.place === p.id
          return (
            <button
              key={p.id}
              data-map-place={p.id}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => setSel(p)}
              title={p.name}
              className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 shadow-lg transition-transform ${
                active ? 'z-10 scale-125 border-cream' : isWp ? 'border-gold' : 'border-ink/60'
              }`}
              style={{ left: sx(g.x), top: sy(g.z), width: iconSize, height: iconSize, background: p.color, fontSize: iconSize * 0.5 }}
            >
              {PLACE_ICON[p.kind]}
            </button>
          )
        })}
        {/* legend */}
        <div className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap gap-x-3 gap-y-1 rounded-xl bg-ink/70 px-3 py-1.5 text-[10.5px] text-cream/70">
          <span>
            <b className="text-[#ff8a5b]">▲</b> you
          </span>
          <span>
            <b className="text-gold">━</b> route
          </span>
          <span>
            <b className="text-[#9f7aea]">┅</b> metro
          </span>
          <span>🛵 rentals</span>
          <span className="max-sm:hidden">{touch ? 'Pinch to zoom, drag to pan' : 'Scroll to zoom, drag to pan'}</span>
        </div>
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setView((v) => clampView({ ...v, cx: player.pos.x, cz: player.pos.z, k: Math.max(v.k, 1.6) }))}
          className="absolute right-2 bottom-2 rounded-full bg-cream/90 px-3 py-1.5 text-[12px] font-semibold text-ink shadow"
        >
          ◎ Me
        </button>
        {sel && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="glass anim-fade-up absolute top-3 left-1/2 z-20 w-[min(92%,380px)] -translate-x-1/2 rounded-2xl p-4"
            data-map-card
          >
            <div className="flex items-start gap-3">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-[22px]" style={{ background: sel.color }}>
                {PLACE_ICON[sel.kind]}
              </div>
              <div className="min-w-0 flex-1">
                <div className="font-display text-[18px] leading-tight font-bold">{sel.name}</div>
                <div className="text-[12px] text-cream/60">
                  {sel.district} · {Math.round(Math.hypot(PLACE_GEO_BY_ID[sel.id].x - player.pos.x, PLACE_GEO_BY_ID[sel.id].z - player.pos.z))} m away
                </div>
                <div className="mt-1 text-[12.5px] text-cream/80 italic">{sel.tagline}</div>
                <div className="mt-1 text-[12px] text-cream/60">
                  {sel.keeper.name}, {sel.keeper.role}
                  {sel.learnVenue && mode === 'learn' ? ' · part of the founder course' : ''}
                </div>
              </div>
              <button onClick={() => setSel(null)} className="-mt-1 -mr-1 px-2 text-cream/50 hover:text-cream" aria-label="Close">
                ✕
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => mark(sel)} className="rounded-xl bg-cream/10 px-3 py-2.5 text-[13px] font-semibold hover:bg-cream/20" data-map-waypoint>
                📍 Set waypoint
              </button>
              <button onClick={() => go(sel)} className="rounded-xl bg-coral px-3 py-2.5 text-[13px] font-bold text-ink hover:bg-peach" data-map-travel>
                🛺 Book an auto
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
