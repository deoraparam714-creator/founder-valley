import { useEffect, useRef } from 'react'
import { useNav } from '../../game/nav'
import { PLACE_BY_ID } from '../../game/places'
import { camInfo } from '../../world/camProbe'
import { PLACE_GEO, districtAt, roadAt } from '../../world/city/plan'
import { player } from '../../world/playerState'
import { useIsTouch } from '../touch'
import { baseMap, PLACE_ICON, SCALE, toMap } from './mapArt'

/**
 * Rotating minimap (camera-forward is up), with the GPS route, the waypoint (pinned to the rim when off-map),
 * nearby places and a "where am I" line. Tap it to open the full map.
 */
export function Minimap() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const label = useRef<HTMLDivElement>(null)
  const touch = useIsTouch()
  const size = touch ? 118 : 172
  const setMapOpen = useNav((s) => s.setMapOpen)

  useEffect(() => {
    const c = canvas.current!
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    c.width = size * dpr
    c.height = size * dpr
    const g = c.getContext('2d')!
    const base = baseMap()
    let raf = 0
    let lastDraw = 0
    let lastLabel = ''
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (now - lastDraw < 50) return // ~20 fps is plenty
      lastDraw = now
      const driving = !!player.vehicle
      const metres = driving ? 150 : 85 // view radius
      const half = size / 2
      const k = (half / metres) * dpr // device px per metre
      const zoom = k / SCALE
      const p = toMap(player.pos.x, player.pos.z)
      const rot = -camInfo.yaw
      g.setTransform(1, 0, 0, 1, 0, 0)
      g.clearRect(0, 0, c.width, c.height)
      g.save()
      g.beginPath()
      g.arc(half * dpr, half * dpr, half * dpr - 1, 0, Math.PI * 2)
      g.clip()
      g.fillStyle = '#1f2421'
      g.fillRect(0, 0, c.width, c.height)
      g.translate(half * dpr, half * dpr)
      g.rotate(rot)
      g.scale(zoom, zoom)
      g.translate(-p.x, -p.y)
      g.imageSmoothingEnabled = true
      g.drawImage(base, 0, 0)
      // route
      const nav = useNav.getState()
      if (nav.waypoint && nav.route.length > 1) {
        g.strokeStyle = '#ffd166'
        g.lineWidth = 5 / zoom
        g.lineJoin = 'round'
        g.lineCap = 'round'
        g.beginPath()
        nav.route.forEach((q, i) => {
          const m = toMap(q.x, q.z)
          if (i === 0) g.moveTo(m.x, m.y)
          else g.lineTo(m.x, m.y)
        })
        g.stroke()
      }
      g.restore()

      // icons stay upright: transform positions by hand
      const cos = Math.cos(rot)
      const sin = Math.sin(rot)
      const toScreen = (x: number, z: number) => {
        const dx = (x - player.pos.x) * k
        const dz = (z - player.pos.z) * k
        return { x: half * dpr + dx * cos - dz * sin, y: half * dpr + dx * sin + dz * cos }
      }
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.font = `${11 * dpr}px system-ui, sans-serif`
      for (const pg of PLACE_GEO) {
        const dx = pg.x - player.pos.x
        const dz = pg.z - player.pos.z
        if (dx * dx + dz * dz > metres * metres * 0.8) continue
        const s = toScreen(pg.x, pg.z)
        g.fillStyle = 'rgba(15,12,30,0.75)'
        g.beginPath()
        g.arc(s.x, s.y, 8 * dpr, 0, Math.PI * 2)
        g.fill()
        g.fillText(PLACE_ICON[PLACE_BY_ID[pg.id].kind], s.x, s.y + 0.5 * dpr)
      }
      // waypoint (pinned to the rim if outside)
      if (nav.waypoint) {
        let s = toScreen(nav.waypoint.x, nav.waypoint.z)
        const vx = s.x - half * dpr
        const vy = s.y - half * dpr
        const d = Math.hypot(vx, vy)
        const rim = (half - 9) * dpr
        if (d > rim) s = { x: half * dpr + (vx / d) * rim, y: half * dpr + (vy / d) * rim }
        g.fillStyle = '#ffd166'
        g.strokeStyle = '#1b1530'
        g.lineWidth = 2 * dpr
        g.beginPath()
        g.arc(s.x, s.y, 6 * dpr, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      // the founder: an arrow pointing where they face
      const face = Math.PI - player.heading + rot
      g.save()
      g.translate(half * dpr, half * dpr)
      g.rotate(face)
      g.fillStyle = '#ff8a5b'
      g.strokeStyle = '#fff'
      g.lineWidth = 1.5 * dpr
      g.beginPath()
      g.moveTo(0, -9 * dpr)
      g.lineTo(6 * dpr, 7 * dpr)
      g.lineTo(0, 3.5 * dpr)
      g.lineTo(-6 * dpr, 7 * dpr)
      g.closePath()
      g.fill()
      g.stroke()
      g.restore()
      // north tick on the rim
      const n = toScreen(player.pos.x, player.pos.z - 1e4)
      const nx = n.x - half * dpr
      const ny = n.y - half * dpr
      const nd = Math.hypot(nx, ny) || 1
      g.fillStyle = '#fff'
      g.font = `bold ${10 * dpr}px system-ui, sans-serif`
      g.fillText('N', half * dpr + (nx / nd) * (half - 8) * dpr, half * dpr + (ny / nd) * (half - 8) * dpr)

      const road = roadAt(player.pos.x, player.pos.z)
      const text = `${road ? road.name + ' · ' : ''}${districtAt(player.pos.x, player.pos.z).name}`
      if (text !== lastLabel && label.current) {
        lastLabel = text
        label.current.textContent = text
      }
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [size])

  return (
    <div className="pointer-events-auto flex flex-col items-center gap-1" data-minimap>
      <button
        onClick={() => setMapOpen(true)}
        title="Open the city map (M)"
        className="relative rounded-full border-2 border-cream/25 shadow-[0_10px_40px_-10px_rgba(0,0,0,0.7)] transition-transform active:scale-95"
        style={{ width: size, height: size }}
      >
        <canvas ref={canvas} style={{ width: size, height: size }} className="block rounded-full" />
        <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded-full bg-ink/85 px-2 py-0.5 font-mono text-[9px] font-bold tracking-[0.15em] text-cream/80">
          MAP
        </span>
      </button>
      <div
        ref={label}
        className="glass max-w-[200px] truncate rounded-full px-2.5 py-0.5 text-center text-[10.5px] font-medium text-cream/85 compact:max-w-[150px] compact:text-[9.5px] [@media(max-height:500px)]:hidden"
      />
    </div>
  )
}
