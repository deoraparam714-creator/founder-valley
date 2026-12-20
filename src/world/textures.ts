/**
 * Procedural canvas textures for the street (no network, no image files).
 *
 * Every generator is cached: the first call paints a canvas, later calls return the same THREE.Texture,
 * so materials across the world share GPU memory. Albedo maps are sRGB; roughness/metalness ("orm") maps
 * are linear and pack roughness in G and metalness in B (three's convention), so one texture can feed both.
 * Sizes stay ≤ 1024 px; mipmaps + anisotropy are on for the ground textures seen at grazing angles.
 */
import * as THREE from 'three'
import { mulberry32 } from '../game/rng'

export interface PBRSet {
  map: THREE.Texture
  /** G = roughness, B = metalness (linear) */
  orm?: THREE.Texture
}

const cache = new Map<string, unknown>()
function cached<T>(key: string, make: () => T): T {
  let v = cache.get(key) as T | undefined
  if (!v) {
    v = make()
    cache.set(key, v)
  }
  return v
}

function canvas(w: number, h: number) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return { c, g: c.getContext('2d')! }
}

function tex(c: HTMLCanvasElement, srgb: boolean, repeat = true, aniso = 8) {
  const t = new THREE.CanvasTexture(c)
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace
  t.anisotropy = aniso
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** Tileable value-noise fbm in [0,1], sampled at integer pixel coords of a size×size tile. */
function fbmField(size: number, seed: number, baseCells = 8, octaves = 5, gain = 0.5): Float32Array {
  const rand = mulberry32(seed)
  const out = new Float32Array(size * size)
  let amp = 1
  let total = 0
  let cells = baseCells
  for (let o = 0; o < octaves; o++) {
    const grid = new Float32Array(cells * cells)
    for (let i = 0; i < grid.length; i++) grid[i] = rand()
    const scale = cells / size
    for (let y = 0; y < size; y++) {
      const gy = y * scale
      const y0 = Math.floor(gy)
      const fy = gy - y0
      const sy = fy * fy * (3 - 2 * fy)
      const r0 = (y0 % cells) * cells
      const r1 = ((y0 + 1) % cells) * cells
      for (let x = 0; x < size; x++) {
        const gx = x * scale
        const x0 = Math.floor(gx)
        const fx = gx - x0
        const sx = fx * fx * (3 - 2 * fx)
        const c0 = x0 % cells
        const c1 = (x0 + 1) % cells
        const a = grid[r0 + c0] + (grid[r0 + c1] - grid[r0 + c0]) * sx
        const b = grid[r1 + c0] + (grid[r1 + c1] - grid[r1 + c0]) * sx
        out[y * size + x] += (a + (b - a) * sy) * amp
      }
    }
    total += amp
    amp *= gain
    cells *= 2
    if (cells > size) break
  }
  for (let i = 0; i < out.length; i++) out[i] /= total
  return out
}

const clamp255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v)

/** Paint a field into an RGBA canvas: fn(x, y, i) -> writes into px at index. */
function paint(size: number, fn: (x: number, y: number, i: number, px: Uint8ClampedArray) => void) {
  const { c, g } = canvas(size, size)
  const img = g.createImageData(size, size)
  const px = img.data
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) fn(x, y, y * size + x, px)
  g.putImageData(img, 0, 0)
  return { c, g }
}

/** Draw a soft blotch (wraps around the tile edges so the texture stays seamless). */
function blotch(g: CanvasRenderingContext2D, size: number, x: number, y: number, r: number, color: string, alpha: number) {
  for (const ox of [-size, 0, size])
    for (const oy of [-size, 0, size]) {
      const cx = x + ox
      const cy = y + oy
      if (cx + r < 0 || cx - r > size || cy + r < 0 || cy - r > size) continue
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r)
      grad.addColorStop(0, color.replace('A', String(alpha)))
      grad.addColorStop(1, color.replace('A', '0'))
      g.fillStyle = grad
      g.fillRect(cx - r, cy - r, r * 2, r * 2)
    }
}

/** Random-walk crack line. */
function crack(g: CanvasRenderingContext2D, rand: () => number, x: number, y: number, len: number, color: string, width = 1) {
  g.strokeStyle = color
  g.lineWidth = width
  g.beginPath()
  g.moveTo(x, y)
  let a = rand() * Math.PI * 2
  for (let i = 0; i < len; i++) {
    a += (rand() - 0.5) * 0.9
    x += Math.cos(a) * 3
    y += Math.sin(a) * 3
    g.lineTo(x, y)
    if (rand() < 0.06) {
      g.stroke()
      crack(g, rand, x, y, len * 0.3, color, Math.max(0.5, width * 0.6))
      g.beginPath()
      g.moveTo(x, y)
    }
  }
  g.stroke()
}

// ---------------------------------------------------------------- ground

/** Weathered Bengaluru asphalt: aggregate, tar patches, oil stains, hairline cracks. One tile ≈ 4×4 units. */
export function asphaltTextures(): PBRSet {
  return cached('asphalt', () => {
    const S = 1024
    const n = fbmField(S, 11, 6, 6)
    const fine = fbmField(S, 12, 64, 3)
    const rand = mulberry32(13)
    const { c, g } = paint(S, (_x, _y, i, px) => {
      const v = 92 + (n[i] - 0.5) * 30 + (fine[i] - 0.5) * 22
      px[i * 4] = clamp255(v + 2)
      px[i * 4 + 1] = clamp255(v + 1)
      px[i * 4 + 2] = clamp255(v - 1)
      px[i * 4 + 3] = 255
    })
    // oil / tyre stains
    for (let k = 0; k < 14; k++) blotch(g, S, rand() * S, rand() * S, 16 + rand() * 50, 'rgba(15,14,16,A)', 0.18 + rand() * 0.2)
    // dusty lighter areas
    for (let k = 0; k < 10; k++) blotch(g, S, rand() * S, rand() * S, 60 + rand() * 140, 'rgba(160,150,135,A)', 0.12)
    // aggregate speckles
    for (let k = 0; k < 9000; k++) {
      const l = rand() < 0.5 ? 120 + rand() * 70 : 30 + rand() * 20
      g.fillStyle = `rgba(${l},${l - 4},${l - 8},${0.35 + rand() * 0.4})`
      const s = rand() < 0.85 ? 1 : 2
      g.fillRect(rand() * S, rand() * S, s, s)
    }
    for (let k = 0; k < 16; k++) crack(g, rand, rand() * S, rand() * S, 30 + rand() * 60, 'rgba(20,20,22,0.55)', 1.2)
    const map = tex(c, true)
    // roughness: worn asphalt is rough; stains/tar a touch smoother
    const src = g.getImageData(0, 0, S, S).data
    const { c: rc } = paint(S, (_x, _y, i, px) => {
      const l = src[i * 4] / 255
      const r = 0.72 + l * 0.35 + (fine[i] - 0.5) * 0.1
      px[i * 4] = 255
      px[i * 4 + 1] = clamp255(r * 255)
      px[i * 4 + 2] = 0
      px[i * 4 + 3] = 255
    })
    return { map, orm: tex(rc, false) }
  })
}

/** Footpath pavers: 2:1 concrete blocks in grey with a faded red band, sand in the joints, grime. One tile = 2×2 units. */
export function paverTextures(): PBRSet {
  return cached('pavers', () => {
    const S = 512
    const grime = fbmField(S, 21, 4, 5)
    const fine = fbmField(S, 22, 64, 2)
    const rand = mulberry32(23)
    const { c, g } = paint(S, (_x, _y, i, px) => {
      px[i * 4] = 70
      px[i * 4 + 1] = 66
      px[i * 4 + 2] = 60
      px[i * 4 + 3] = 255
    })
    const rows = 16
    const ph = S / rows
    const pw = ph * 2
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? pw / 2 : 0
      for (let x = -pw; x < S + pw; x += pw) {
        const red = r % 8 === 3 || r % 8 === 4
        const base = red ? [150, 98, 84] : [152, 148, 140]
        const t = (rand() - 0.5) * 26
        const broken = rand() < 0.03
        g.fillStyle = broken
          ? 'rgb(96,86,74)'
          : `rgb(${clamp255(base[0] + t)},${clamp255(base[1] + t)},${clamp255(base[2] + t)})`
        const gap = 2.5
        g.fillRect(x + off + gap / 2, r * ph + gap / 2, pw - gap, ph - gap)
        // bevel highlight
        g.fillStyle = 'rgba(255,255,255,0.07)'
        g.fillRect(x + off + gap / 2, r * ph + gap / 2, pw - gap, 2)
        g.fillStyle = 'rgba(0,0,0,0.12)'
        g.fillRect(x + off + gap / 2, r * ph + ph - gap / 2 - 2, pw - gap, 2)
      }
    }
    // grime + speckle overlay
    const img = g.getImageData(0, 0, S, S)
    const px = img.data
    for (let i = 0; i < S * S; i++) {
      const k = 0.78 + grime[i] * 0.32 + (fine[i] - 0.5) * 0.12
      px[i * 4] = clamp255(px[i * 4] * k)
      px[i * 4 + 1] = clamp255(px[i * 4 + 1] * k)
      px[i * 4 + 2] = clamp255(px[i * 4 + 2] * k * 0.98)
    }
    g.putImageData(img, 0, 0)
    for (let k = 0; k < 14; k++) blotch(g, S, rand() * S, rand() * S, 8 + rand() * 30, 'rgba(40,30,26,A)', 0.25)
    for (let k = 0; k < 6; k++) blotch(g, S, rand() * S, rand() * S, 5 + rand() * 9, 'rgba(120,30,30,A)', 0.25) // paan
    const map = tex(c, true)
    const src = g.getImageData(0, 0, S, S).data
    const { c: rc } = paint(S, (_x, _y, i, px2) => {
      const l = src[i * 4 + 1] / 255
      px2[i * 4] = 255
      px2[i * 4 + 1] = clamp255((0.95 - l * 0.25) * 255)
      px2[i * 4 + 2] = 0
      px2[i * 4 + 3] = 255
    })
    return { map, orm: tex(rc, false) }
  })
}

/** Concrete (roof slabs, bases, distant ground): grey with stains, cracks, waterproofing patches. Neutral, tint via colour. */
export function concreteTextures(): PBRSet {
  return cached('concrete', () => {
    const S = 512
    const n = fbmField(S, 31, 4, 6)
    const fine = fbmField(S, 32, 64, 3)
    const rand = mulberry32(33)
    const { c, g } = paint(S, (_x, _y, i, px) => {
      const v = 190 + (n[i] - 0.5) * 60 + (fine[i] - 0.5) * 26
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v - 2)
      px[i * 4 + 2] = clamp255(v - 6)
      px[i * 4 + 3] = 255
    })
    for (let k = 0; k < 16; k++) blotch(g, S, rand() * S, rand() * S, 20 + rand() * 60, 'rgba(70,66,60,A)', 0.2)
    for (let k = 0; k < 10; k++) crack(g, rand, rand() * S, rand() * S, 20 + rand() * 40, 'rgba(60,56,50,0.5)', 1)
    for (let k = 0; k < 3000; k++) {
      g.fillStyle = `rgba(${rand() < 0.5 ? 40 : 230},${rand() < 0.5 ? 40 : 225},${rand() < 0.5 ? 40 : 220},0.25)`
      g.fillRect(rand() * S, rand() * S, 1, 1)
    }
    return { map: tex(c, true) }
  })
}

// ---------------------------------------------------------------- walls

/** Painted plaster, near-white so a material/vertex colour tints it: noise, water stains under sills, mould, hairline cracks. Tile ≈ 4×4 units. */
export function plasterTextures(): PBRSet {
  return cached('plaster', () => {
    const S = 512
    const n = fbmField(S, 41, 4, 6)
    const fine = fbmField(S, 42, 128, 2)
    const streak = fbmField(S, 43, 16, 3)
    const rand = mulberry32(44)
    const { c, g } = paint(S, (x, y, i, px) => {
      let v = 236 + (n[i] - 0.5) * 26 + (fine[i] - 0.5) * 12
      // vertical rain streaks fading downward from the top of each tile (i.e. under each sill)
      const col = streak[x % S] // column-varying
      const fall = Math.max(0, 1 - y / (S * 0.55))
      const s = Math.max(0, col - 0.48) * 2.4 * fall * (0.6 + streak[i] * 0.8)
      v -= s * 70
      // damp band at the bottom of the tile
      const damp = Math.max(0, (y - S * 0.86) / (S * 0.14)) * (0.4 + n[i] * 0.8)
      px[i * 4] = clamp255(v - damp * 50)
      px[i * 4 + 1] = clamp255(v - damp * 44 - s * 4)
      px[i * 4 + 2] = clamp255(v - damp * 40 - s * 14)
      px[i * 4 + 3] = 255
    })
    for (let k = 0; k < 10; k++) blotch(g, S, rand() * S, rand() * S, 18 + rand() * 50, 'rgba(110,100,85,A)', 0.12)
    for (let k = 0; k < 7; k++) crack(g, rand, rand() * S, rand() * S, 14 + rand() * 30, 'rgba(90,80,70,0.45)', 0.8)
    // a couple of patch repairs (slightly different white)
    for (let k = 0; k < 3; k++) {
      g.fillStyle = `rgba(250,248,240,${0.35 + rand() * 0.2})`
      g.fillRect(rand() * S, rand() * S, 20 + rand() * 60, 14 + rand() * 40)
    }
    return { map: tex(c, true) }
  })
}

/** Exposed wire-cut brick with mortar. Tile = 1.2 × 1.2 units. */
export function brickTextures(): PBRSet {
  return cached('brick', () => {
    const S = 512
    const n = fbmField(S, 51, 8, 5)
    const rand = mulberry32(52)
    const { c, g } = paint(S, (_x, _y, i, px) => {
      const v = 176 + (n[i] - 0.5) * 30
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v - 10)
      px[i * 4 + 2] = clamp255(v - 22)
      px[i * 4 + 3] = 255
    })
    const rows = 16
    const bh = S / rows
    const bw = S / 4
    for (let r = 0; r < rows; r++) {
      const off = r % 2 ? bw / 2 : 0
      for (let x = -bw; x < S + bw; x += bw) {
        const t = (rand() - 0.5) * 40
        const dark = rand() < 0.12 ? -35 : 0
        g.fillStyle = `rgb(${clamp255(152 + t + dark)},${clamp255(70 + t * 0.6 + dark)},${clamp255(48 + t * 0.4 + dark)})`
        g.fillRect(x + off + 2, r * bh + 2, bw - 4, bh - 4)
      }
    }
    const img = g.getImageData(0, 0, S, S)
    const px = img.data
    for (let i = 0; i < S * S; i++) {
      const k = 0.85 + n[i] * 0.3
      px[i * 4] = clamp255(px[i * 4] * k)
      px[i * 4 + 1] = clamp255(px[i * 4 + 1] * k)
      px[i * 4 + 2] = clamp255(px[i * 4 + 2] * k)
    }
    g.putImageData(img, 0, 0)
    for (let k = 0; k < 2500; k++) {
      g.fillStyle = `rgba(30,15,10,${rand() * 0.3})`
      g.fillRect(rand() * S, rand() * S, 2, 1)
    }
    return { map: tex(c, true) }
  })
}

/** Painted corrugated / rolling-shutter metal. `vertical` ribs for wall cladding, horizontal for shutters. Neutral grey for tinting. */
export function metalTextures(vertical: boolean): PBRSet {
  return cached('metal' + (vertical ? 'V' : 'H'), () => {
    const S = 256
    const n = fbmField(S, 61, 4, 5)
    const rust = fbmField(S, 62, 8, 4)
    const rand = mulberry32(63)
    const rough = new Uint8ClampedArray(S * S)
    const { c, g } = paint(S, (x, y, i, px) => {
      const t = vertical ? x : y
      const rib = Math.sin((t / S) * Math.PI * 2 * 16)
      let v = 205 + rib * 26 + (n[i] - 0.5) * 30
      // rust bleeding down from rib edges / bottom
      const down = vertical ? y / S : 0.5
      const r = Math.max(0, rust[i] - 0.7) * 2.2 * (0.3 + down)
      v *= 1 - r * 0.35
      px[i * 4] = clamp255(v + r * 60)
      px[i * 4 + 1] = clamp255(v - r * 20)
      px[i * 4 + 2] = clamp255(v - r * 60)
      px[i * 4 + 3] = 255
      rough[i] = clamp255((0.45 + r * 0.5 + (n[i] - 0.5) * 0.2) * 255)
    })
    for (let k = 0; k < 60; k++) {
      g.strokeStyle = `rgba(255,255,255,${0.08 + rand() * 0.1})`
      g.beginPath()
      const x = rand() * S
      const y = rand() * S
      g.moveTo(x, y)
      g.lineTo(x + (rand() - 0.5) * 30, y + (rand() - 0.5) * 6)
      g.stroke()
    }
    const { c: rc } = paint(S, (_x, _y, i, px) => {
      px[i * 4] = 255
      px[i * 4 + 1] = rough[i]
      px[i * 4 + 2] = clamp255(255 - rough[i] * 0.9) // painted steel: metal where paint is intact
      px[i * 4 + 3] = 255
    })
    return { map: tex(c, true), orm: tex(rc, false) }
  })
}

/** Weathered timber planks (doors, carts, frames). Tile = 1 × 1 units, grain along V. */
export function woodTextures(): PBRSet {
  return cached('wood', () => {
    const S = 512
    const n = fbmField(S, 71, 4, 5)
    const rand = mulberry32(72)
    const planks = 6
    const pw = S / planks
    const tones = Array.from({ length: planks }, () => (rand() - 0.5) * 30)
    const { c, g } = paint(S, (x, y, i, px) => {
      const p = Math.floor(x / pw)
      const local = (x % pw) / pw
      const grain = Math.sin((x * 0.9 + n[i] * 60 + Math.sin(y * 0.02 + p) * 6) * 0.6) * 0.5 + 0.5
      let v = 150 + tones[p] + grain * 22 + (n[i] - 0.5) * 30
      if (local < 0.03 || local > 0.97) v *= 0.45
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v * 0.72)
      px[i * 4 + 2] = clamp255(v * 0.48)
      px[i * 4 + 3] = 255
    })
    for (let k = 0; k < 12; k++) blotch(g, S, rand() * S, rand() * S, 6 + rand() * 10, 'rgba(50,30,15,A)', 0.4)
    return { map: tex(c, true) }
  })
}

/** Ochre/terracotta Mangalore roof tiles. Tile = 2 × 2 units. */
export function roofTileTextures(): PBRSet {
  return cached('rooftile', () => {
    const S = 256
    const n = fbmField(S, 81, 8, 4)
    const { c } = paint(S, (x, y, i, px) => {
      const col = (x % 32) / 32
      const row = (y % 32) / 32
      const curve = Math.sin(col * Math.PI)
      const lip = row > 0.82 ? 0.55 : 1
      const v = (0.62 + curve * 0.38) * lip * (0.8 + n[i] * 0.35)
      px[i * 4] = clamp255(172 * v)
      px[i * 4 + 1] = clamp255(96 * v)
      px[i * 4 + 2] = clamp255(72 * v)
      px[i * 4 + 3] = 255
    })
    return { map: tex(c, true) }
  })
}

// ---------------------------------------------------------------- glass

/**
 * VC tower curtain wall: 4 panels wide × 8 floors tall per tile (one floor = 1.6 units, one panel ≈ 2.55 units).
 * map: tinted glass + darker spandrels + light mullions; orm: glass smooth & metallic (so it mirrors the env map);
 * emissive: office lights for night (warm/cool mix, ~40% lit).
 */
export function curtainWallTextures(): PBRSet & { emissive: THREE.Texture } {
  return cached('curtain', () => {
    const W = 512
    const H = 1024
    const cols = 4
    const floors = 8
    const cw = W / cols
    const fh = H / floors
    const rand = mulberry32(91)
    const { c, g } = canvas(W, H)
    const { c: rc, g: rg } = canvas(W, H)
    const { c: ec, g: eg } = canvas(W, H)
    eg.fillStyle = '#000'
    eg.fillRect(0, 0, W, H)
    for (let f = 0; f < floors; f++) {
      for (let k = 0; k < cols; k++) {
        const x = k * cw
        const y = f * fh
        const t = (rand() - 0.5) * 18
        // glass: deep blue-green; vary per panel so reflections break up
        g.fillStyle = `rgb(${clamp255(44 + t)},${clamp255(62 + t)},${clamp255(72 + t)})`
        g.fillRect(x, y, cw, fh)
        const grad = g.createLinearGradient(x, y, x + cw, y + fh)
        grad.addColorStop(0, 'rgba(255,255,255,0.05)')
        grad.addColorStop(1, 'rgba(0,0,0,0.08)')
        g.fillStyle = grad
        g.fillRect(x, y, cw, fh)
        rg.fillStyle = `rgb(255,${clamp255(14 + rand() * 18)},235)`
        rg.fillRect(x, y, cw, fh)
        // lit office (blinds partly drawn)
        const lit = rand() < 0.42
        if (lit) {
          const warm = rand() < 0.7
          eg.fillStyle = warm ? `rgb(255,${200 + ((rand() * 30) | 0)},140)` : 'rgb(190,225,255)'
          const blind = rand() * 0.4
          eg.fillRect(x + 4, y + 14 + fh * blind * 0.6, cw - 8, fh * (0.72 - blind * 0.6) - 10)
          eg.fillStyle = 'rgba(0,0,0,0.5)'
          eg.fillRect(x + cw * (0.2 + rand() * 0.5), y + fh * 0.5, 18, fh * 0.3) // someone at a desk
        }
      }
      // spandrel / slab band at the bottom of each floor
      g.fillStyle = '#3a3f44'
      g.fillRect(0, f * fh + fh - 18, W, 18)
      rg.fillStyle = 'rgb(255,120,90)'
      rg.fillRect(0, f * fh + fh - 18, W, 18)
      g.fillStyle = '#c6c9cc'
      g.fillRect(0, f * fh + fh - 20, W, 3)
      rg.fillStyle = 'rgb(255,70,230)'
      rg.fillRect(0, f * fh + fh - 20, W, 3)
    }
    // mullions
    for (let k = 0; k <= cols; k++) {
      g.fillStyle = '#b9bdc0'
      g.fillRect(k * cw - 3, 0, 6, H)
      rg.fillStyle = 'rgb(255,80,230)'
      rg.fillRect(k * cw - 3, 0, 6, H)
      eg.fillStyle = '#000'
      eg.fillRect(k * cw - 3, 0, 6, H)
    }
    return { map: tex(c, true), orm: tex(rc, false), emissive: tex(ec, true) }
  })
}

// ---------------------------------------------------------------- foliage

/** Leaf-cluster alpha texture (green-neutral, tint per instance). Used with alphaTest on blob canopies. */
export function leafTexture(): THREE.Texture {
  return cached('leaf', () => {
    const S = 256
    const rand = mulberry32(101)
    const { c, g } = canvas(S, S)
    g.clearRect(0, 0, S, S)
    for (let k = 0; k < 330; k++) {
      const x = rand() * S
      const y = rand() * S
      const a = rand() * Math.PI * 2
      const l = 6 + rand() * 7
      const v = 110 + rand() * 130
      g.fillStyle = `rgb(${v * 0.9},${v},${v * 0.8})`
      for (const ox of [-S, 0, S])
        for (const oy of [-S, 0, S]) {
          g.save()
          g.translate(x + ox, y + oy)
          g.rotate(a)
          g.beginPath()
          g.ellipse(0, 0, l, l * 0.42, 0, 0, Math.PI * 2)
          g.fill()
          g.restore()
        }
    }
    const t = tex(c, true, true, 4)
    return t
  })
}

/** Grey-brown bark (rain tree / gulmohar). */
export function barkTexture(): THREE.Texture {
  return cached('bark', () => {
    const S = 256
    const n = fbmField(S, 111, 8, 5)
    const { c } = paint(S, (x, _y, i, px) => {
      const ridge = Math.abs(Math.sin(x * 0.18 + n[i] * 8))
      const v = 70 + ridge * 50 + (n[i] - 0.5) * 40
      px[i * 4] = clamp255(v * 1.05)
      px[i * 4 + 1] = clamp255(v * 0.95)
      px[i * 4 + 2] = clamp255(v * 0.82)
      px[i * 4 + 3] = 255
    })
    return tex(c, true, true, 4)
  })
}

// ---------------------------------------------------------------- road paint, decals, glows

/** Kerb stones painted in alternating black and yellow, worn. One tile = 2 stones (u 0..1 = 2 units). */
export function kerbTexture(): THREE.Texture {
  return cached('kerb', () => {
    const W = 256
    const H = 64
    const n = fbmField(W, 121, 8, 4)
    const { c, g } = canvas(W, H)
    const img = g.createImageData(W, H)
    const px = img.data
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const yellow = x < W / 2
        const wear = n[(y * 4) % W * W + x] // reuse field
        const chip = wear > 0.68
        let r = yellow ? 222 : 34
        let gg = yellow ? 178 : 34
        let b = yellow ? 52 : 34
        if (chip) {
          r = 150
          gg = 146
          b = 138
        }
        const k = 0.8 + wear * 0.3
        const edge = x % (W / 2) < 3 ? 0.5 : 1
        px[i * 4] = clamp255(r * k * edge)
        px[i * 4 + 1] = clamp255(gg * k * edge)
        px[i * 4 + 2] = clamp255(b * k * edge)
        px[i * 4 + 3] = 255
      }
    g.putImageData(img, 0, 0)
    return tex(c, true)
  })
}

/**
 * Road markings for one 4-unit stretch of the 9-unit-wide road (z 1.5..10.5): a solid shoulder line at z 6.85,
 * a dashed centre line between the two traffic lanes at z 8.7, and a solid edge line at z 10.25. White, faded.
 * u along x (repeat 30 over 120 units), v across the road (v=0 at z 10.5 … v=1 at z 1.5 with the plane rotated -π/2).
 */
export function roadMarkingTexture(): THREE.Texture {
  return cached('lanes', () => {
    const W = 256
    const H = 576 // 64 px / unit
    const ppu = 64
    const n = fbmField(256, 131, 16, 4)
    const { c, g } = canvas(W, H)
    g.clearRect(0, 0, W, H)
    const zToY = (z: number) => (z - 1.5) * ppu // canvas y=0 at top → texture v=1 → z=1.5 after rotation
    const paintLine = (z: number, w: number, x0: number, x1: number) => {
      g.fillStyle = 'rgba(236,234,224,1)'
      g.fillRect(x0, zToY(z) - (w * ppu) / 2, x1 - x0, w * ppu)
    }
    paintLine(6.85, 0.12, 0, W)
    paintLine(8.7, 0.14, 0, W * 0.5)
    paintLine(10.25, 0.12, 0, W)
    // fade: knock out pixels with noise
    const img = g.getImageData(0, 0, W, H)
    const px = img.data
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const v = n[(y % 256) * 256 + x]
        const a = px[i * 4 + 3] / 255
        px[i * 4 + 3] = clamp255(a * Math.min(1, Math.max(0, (v - 0.25) * 2.2)) * 200)
      }
    g.putImageData(img, 0, 0)
    const t = tex(c, true)
    t.wrapT = THREE.ClampToEdgeWrapping
    return t
  })
}

/** Zebra crossing (7 bars across the road), faded. */
export function zebraTexture(): THREE.Texture {
  return cached('zebra', () => {
    const W = 128
    const H = 512
    const n = fbmField(128, 141, 8, 4)
    const { c, g } = canvas(W, H)
    g.clearRect(0, 0, W, H)
    const bars = 7
    const pitch = H / bars
    for (let k = 0; k < bars; k++) {
      g.fillStyle = 'rgb(232,230,220)'
      g.fillRect(4, k * pitch + pitch * 0.25, W - 8, pitch * 0.5)
    }
    const img = g.getImageData(0, 0, W, H)
    const px = img.data
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const v = n[(y % 128) * 128 + x]
        px[i * 4 + 3] = clamp255((px[i * 4 + 3] / 255) * Math.min(1, Math.max(0, (v - 0.22) * 2.4)) * 215)
      }
    g.putImageData(img, 0, 0)
    return tex(c, true, false)
  })
}

/** Pothole / tar patch decal atlas: left half = pothole, right half = rough tar patch. RGBA with soft edges. */
export function roadDecalTexture(): THREE.Texture {
  return cached('roaddecal', () => {
    const S = 256
    const rand = mulberry32(151)
    const n = fbmField(S, 152, 8, 5)
    const { c, g } = canvas(S * 2, S)
    const img = g.createImageData(S * 2, S)
    const px = img.data
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S * 2; x++) {
        const i = y * S * 2 + x
        const lx = (x % S) / S - 0.5
        const ly = y / S - 0.5
        const nv = n[y * S + (x % S)]
        if (x < S) {
          const d = Math.hypot(lx, ly * 1.3) + (nv - 0.5) * 0.25
          const hole = d < 0.28
          const rim = d < 0.36
          const v = hole ? 26 + nv * 30 : 58 + nv * 40
          px[i * 4] = clamp255(v + (hole ? 8 : 0))
          px[i * 4 + 1] = clamp255(v + (hole ? 4 : 0))
          px[i * 4 + 2] = clamp255(v)
          px[i * 4 + 3] = hole ? 245 : rim ? clamp255((0.36 - d) * 2400) : 0
        } else {
          const d = Math.max(Math.abs(lx) * 1.1, Math.abs(ly) * 1.25) + (nv - 0.5) * 0.12
          const v = 48 + nv * 22
          px[i * 4] = v
          px[i * 4 + 1] = v
          px[i * 4 + 2] = v + 2
          px[i * 4 + 3] = d < 0.4 ? 150 : d < 0.45 ? clamp255((0.45 - d) * 3000) : 0
        }
      }
    g.putImageData(img, 0, 0)
    for (let k = 0; k < 200; k++) {
      g.fillStyle = `rgba(150,140,125,${rand() * 0.6})`
      g.fillRect(S * 0.25 + rand() * S * 0.5, S * 0.3 + rand() * S * 0.4, 2, 2)
    }
    return tex(c, true, false)
  })
}

/** Soft radial falloff (white centre → transparent) for light pools, glows and blob shadows. */
export function radialTexture(): THREE.Texture {
  return cached('radial', () => {
    const S = 128
    const { c, g } = canvas(S, S)
    const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
    grad.addColorStop(0, 'rgba(255,255,255,1)')
    grad.addColorStop(0.35, 'rgba(255,255,255,0.55)')
    grad.addColorStop(0.7, 'rgba(255,255,255,0.15)')
    grad.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = grad
    g.fillRect(0, 0, S, S)
    return tex(c, false, false, 1)
  })
}

/** Vertical gradient for the night light cones under street lamps (alpha map: bright at the top, gone at the ground and edges). */
export function coneTexture(): THREE.Texture {
  return cached('cone', () => {
    const W = 64
    const H = 128
    const { c, g } = canvas(W, H)
    const img = g.createImageData(W, H)
    const px = img.data
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const v = 1 - y / H // cone uv v: 0 at bottom → 1 top; canvas y=0 is top (flipY)
        const u = x / W
        const side = Math.sin(u * Math.PI * 2) * 0.5 + 0.5 // fade the silhouette edges a little
        const a = Math.pow(v, 1.6) * (0.55 + side * 0.45)
        const val = clamp255(a * 255)
        px[i * 4] = px[i * 4 + 1] = px[i * 4 + 2] = val
        px[i * 4 + 3] = 255
      }
    g.putImageData(img, 0, 0)
    return tex(c, false, false, 1)
  })
}

/** Canvas awning fabric: wide stripes (colour a / colour b) with a scalloped valance. */
export function awningTexture(a: string, b: string): THREE.Texture {
  return cached('awning' + a + b, () => {
    const W = 256
    const H = 128
    const n = fbmField(128, 161, 8, 4)
    const { c, g } = canvas(W, H)
    for (let k = 0; k < 8; k++) {
      g.fillStyle = k % 2 ? b : a
      g.fillRect((k * W) / 8, 0, W / 8, H)
    }
    const img = g.getImageData(0, 0, W, H)
    const px = img.data
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x
        const k = 0.78 + n[(y % 128) * 128 + (x % 128)] * 0.3 - (y / H) * 0.08
        px[i * 4] = clamp255(px[i * 4] * k)
        px[i * 4 + 1] = clamp255(px[i * 4 + 1] * k)
        px[i * 4 + 2] = clamp255(px[i * 4 + 2] * k)
      }
    g.putImageData(img, 0, 0)
    const t = tex(c, true)
    return t
  })
}

/** Yellow commercial number plate (fictional registration). */
export function plateTexture(text: string): THREE.Texture {
  return cached('plate' + text, () => {
    const { c, g } = canvas(128, 40)
    g.fillStyle = '#e8c63a'
    g.fillRect(0, 0, 128, 40)
    g.strokeStyle = '#222'
    g.lineWidth = 2
    g.strokeRect(2, 2, 124, 36)
    g.fillStyle = '#1a1a1a'
    g.font = 'bold 20px sans-serif'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 64, 21)
    return tex(c, true, false, 1)
  })
}

/** Dispose all cached textures (e.g. on hot reload). */
export function disposeTextures() {
  for (const v of cache.values()) {
    const vv = v as Partial<PBRSet> & { emissive?: THREE.Texture }
    if ((v as THREE.Texture).isTexture) (v as THREE.Texture).dispose()
    else {
      vv.map?.dispose()
      vv.orm?.dispose()
      vv.emissive?.dispose()
    }
  }
  cache.clear()
}

/** Helpers for other procedural texture builders (the city texture layers and sign atlas). */
export const texHelpers = { canvas, tex, fbmField, paint, blotch, crack, clamp255 }
