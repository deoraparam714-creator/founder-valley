/**
 * The city map, drawn once from the plan into an offscreen canvas (shared by the minimap and the full map).
 * Map pixels: px = (x - CITY.x0) * SCALE, py = (z - CITY.z0) * SCALE (north up).
 */
import { PLACE_BY_ID, type PlaceKind } from '../../game/places'
import {
  CITY,
  DISTRICTS,
  JUNCTIONS,
  LANDMARKS,
  LOTS,
  METRO,
  PLACE_GEO,
  RENTALS,
  ROADS,
  STREET_BLOCK,
  WATER,
  corridorRect,
  roadRect,
} from '../../world/city/plan'

export const SCALE = 2
export const MAP_W = Math.round((CITY.x1 - CITY.x0) * SCALE)
export const MAP_H = Math.round((CITY.z1 - CITY.z0) * SCALE)

export const toMap = (x: number, z: number) => ({ x: (x - CITY.x0) * SCALE, y: (z - CITY.z0) * SCALE })
export const fromMap = (px: number, py: number) => ({ x: px / SCALE + CITY.x0, z: py / SCALE + CITY.z0 })

export const PLACE_ICON: Record<PlaceKind, string> = {
  cafe: '☕',
  chai: '🍵',
  restaurant: '🍛',
  bakery: '🥐',
  juice: '🥤',
  cowork: '💻',
  office: '💼',
  home: '🏠',
  mall: '🛍️',
  bank: '🏦',
  metro: 'Ⓜ️',
  techpark: '🏢',
  library: '📖',
  boatclub: '🛶',
  stadium: '🏏',
  market: '🥕',
  police: '🚓',
  hospital: '🏥',
  trucks: '🚚',
  petrol: '⛽',
  garage: '🔧',
  flowers: '🌼',
  busstand: '🚌',
  cinema: '🎬',
  books: '📚',
  gym: '🏋️',
  supermarket: '🛒',
  garden: '🌿',
  school: '🏫',
  college: '🎓',
  canteen: '🍜',
  salon: '💈',
  rental: '🛵',
}

const LANDMARK_FILL: Record<string, string> = {
  lake: '#2f6f5a',
  techpark: '#3b4a63',
  park: '#2f6b3a',
  stadium: '#3d6b35',
  temple: '#6b4a2a',
  mosque: '#4d5a4a',
  church: '#5a4d5e',
  garden: '#2f6b3a',
  campus: '#5d5535',
  metrodepot: '#3d3d46',
  busdepot: '#3d3d46',
  nanditemple: '#6b4a2a',
}

let cached: HTMLCanvasElement | null = null

/** The base map (roads, blocks, parks, water, metro). Drawn once, then reused. */
export function baseMap(): HTMLCanvasElement {
  if (cached) return cached
  const c = document.createElement('canvas')
  c.width = MAP_W
  c.height = MAP_H
  const g = c.getContext('2d')!
  const R = (x0: number, z0: number, x1: number, z1: number) => {
    const a = toMap(x0, z0)
    return [a.x, a.y, (x1 - x0) * SCALE, (z1 - z0) * SCALE] as const
  }
  // ground
  g.fillStyle = '#1f2421'
  g.fillRect(0, 0, MAP_W, MAP_H)
  // district tints
  for (const d of DISTRICTS) {
    g.fillStyle = d.color + '2e'
    g.fillRect(...R(d.rect.x0, d.rect.z0, d.rect.x1, d.rect.z1))
  }
  // landmarks
  for (const l of LANDMARKS) {
    g.fillStyle = LANDMARK_FILL[l.kind] ?? '#444'
    const [x, y, w, h] = R(l.rect.x0, l.rect.z0, l.rect.x1, l.rect.z1)
    g.beginPath()
    g.roundRect(x, y, w, h, 6)
    g.fill()
  }
  // water
  g.fillStyle = '#3a8fb7'
  for (const w of WATER) {
    const p = toMap(w.x, w.z)
    g.beginPath()
    g.ellipse(p.x, p.y, w.rx * SCALE, w.rz * SCALE, 0, 0, Math.PI * 2)
    g.fill()
  }
  // buildings
  g.fillStyle = '#4a4740'
  for (const l of LOTS) g.fillRect(...R(l.x0, l.z0, l.x1, l.z1))
  g.fillStyle = '#5a5248'
  g.fillRect(...R(STREET_BLOCK.x0, STREET_BLOCK.z0, STREET_BLOCK.x1, STREET_BLOCK.z1))
  for (const p of PLACE_GEO) {
    if (!p.lot) continue
    g.fillStyle = (PLACE_BY_ID[p.id]?.color ?? '#888') + '99'
    g.fillRect(...R(p.lot.x0, p.lot.z0, p.lot.x1, p.lot.z1))
  }
  for (const r of RENTALS) {
    g.fillStyle = '#f6ad5555'
    g.fillRect(...R(r.yard.x0, r.yard.z0, r.yard.x1, r.yard.z1))
  }
  // sidewalks, then carriageways on top
  g.fillStyle = '#6b665c'
  for (const r of ROADS) {
    const k = corridorRect(r)
    g.fillRect(...R(k.x0, k.z0, k.x1, k.z1))
  }
  for (const r of ROADS) {
    const k = roadRect(r)
    g.fillStyle = r.major ? '#e8dcc4' : '#c9c0ae'
    g.fillRect(...R(k.x0, k.z0, k.x1, k.z1))
  }
  // junction boxes (cover the sidewalk seams)
  for (const j of JUNCTIONS) {
    g.fillStyle = ROADS.find((r) => r.id === j.ew)!.major ? '#e8dcc4' : '#c9c0ae'
    g.fillRect(...R(j.x - j.hx, j.z - j.hz, j.x + j.hx, j.z + j.hz))
  }
  // metro line
  g.strokeStyle = '#9f7aea'
  g.lineWidth = 3
  g.setLineDash([10, 6])
  g.beginPath()
  g.moveTo(toMap(METRO.x0, METRO.z).x, toMap(METRO.x0, METRO.z).y)
  g.lineTo(toMap(METRO.x1, METRO.z).x, toMap(METRO.x1, METRO.z).y)
  g.stroke()
  g.setLineDash([])
  for (const s of METRO.stations) {
    const p = toMap(s.x, METRO.z)
    g.fillStyle = '#9f7aea'
    g.beginPath()
    g.roundRect(p.x - 16, p.y - 7, 32, 14, 5)
    g.fill()
  }
  cached = c
  return c
}

/** District label positions (centre of each district rect). */
export const DISTRICT_LABELS = DISTRICTS.map((d) => ({ name: d.name, x: (d.rect.x0 + d.rect.x1) / 2, z: (d.rect.z0 + d.rect.z1) / 2 }))

/** Major road labels (midpoint of the longest stretch). */
export const ROAD_LABELS = ROADS.filter((r) => r.major).map((r) => {
  const mid = r.axis === 'x' ? { x: -160 + (r.c % 7), z: r.c } : { x: r.c, z: 70 }
  return { name: r.name, axis: r.axis, ...mid }
})
