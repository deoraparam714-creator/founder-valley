/**
 * The city's tiling textures, packed into ONE DataArrayTexture (256 × 256 × N layers, sRGB, mipmapped).
 * Every city material samples it by layer index, so plaster, brick, pavers, shutters and lawns share one
 * texture binding and merged geometry never has to split by texture.
 *
 * Alpha is a mask, not opacity: on window/curtain layers it marks panes that light up at night (0 = lit),
 * on the awning layer it marks the coloured stripes (the rest stays canvas white).
 */
import * as THREE from 'three'
import { mulberry32 } from '../../game/rng'
import {
  asphaltTextures,
  brickTextures,
  concreteTextures,
  kerbTexture,
  leafTexture,
  metalTextures,
  paverTextures,
  plasterTextures,
  roofTileTextures,
  texHelpers,
  woodTextures,
} from '../textures'

const { canvas, fbmField, clamp255, blotch, crack } = texHelpers

export const LAYER = {
  plaster: 0,
  brick: 1,
  concrete: 2,
  metalV: 3,
  shutter: 4,
  wood: 5,
  rooftile: 6,
  pavers: 7,
  kerb: 8,
  asphalt: 9,
  stone: 10,
  awning: 11,
  grass: 12,
  soil: 13,
  hedge: 14,
  tiles: 15,
  curtain: 16,
  windows: 17,
  asbestos: 18,
  jali: 19,
  sculpt: 20,
  marble: 21,
  ballast: 22,
} as const
export type LayerName = keyof typeof LAYER

const S = 256
const N = Object.keys(LAYER).length

type Painter = () => { c: HTMLCanvasElement; alpha?: Uint8Array }

function fromCanvas(src: HTMLCanvasElement | OffscreenCanvas | ImageBitmap | undefined, tint?: (g: CanvasRenderingContext2D) => void) {
  const { c, g } = canvas(S, S)
  if (src) g.drawImage(src as CanvasImageSource, 0, 0, S, S)
  tint?.(g)
  return { c }
}

function img(t: THREE.Texture) {
  return t.image as HTMLCanvasElement
}

/** Field → canvas helper. */
function field(fn: (x: number, y: number, i: number, px: Uint8ClampedArray) => void) {
  const { c, g } = canvas(S, S)
  const im = g.createImageData(S, S)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) fn(x, y, y * S + x, im.data)
  for (let i = 0; i < S * S; i++) im.data[i * 4 + 3] = 255
  g.putImageData(im, 0, 0)
  return { c, g }
}

const PAINTERS: Record<LayerName, Painter> = {
  plaster: () => fromCanvas(img(plasterTextures().map)),
  brick: () => {
    // two brick tiles across (the street texture is 1.2 m per tile; the city uses 2.4 m per layer tile)
    const { c, g } = canvas(S, S)
    const b = img(brickTextures().map)
    g.drawImage(b, 0, 0, S / 2, S / 2)
    g.drawImage(b, S / 2, 0, S / 2, S / 2)
    g.drawImage(b, 0, S / 2, S / 2, S / 2)
    g.drawImage(b, S / 2, S / 2, S / 2, S / 2)
    return { c }
  },
  concrete: () => fromCanvas(img(concreteTextures().map)),
  metalV: () => fromCanvas(img(metalTextures(true).map)),
  shutter: () => fromCanvas(img(metalTextures(false).map)),
  wood: () => fromCanvas(img(woodTextures().map)),
  rooftile: () => fromCanvas(img(roofTileTextures().map)),
  pavers: () => fromCanvas(img(paverTextures().map)),
  kerb: () => fromCanvas(img(kerbTexture())),
  asphalt: () => fromCanvas(img(asphaltTextures().map)),
  stone: () => {
    // granite ashlar: courses of large blocks, warm grey, weathered
    const n = fbmField(S, 201, 8, 5)
    const rand = mulberry32(202)
    const { c, g } = field((_x, _y, i, px) => {
      const v = 150 + (n[i] - 0.5) * 50
      px[i * 4] = clamp255(v + 6)
      px[i * 4 + 1] = clamp255(v + 2)
      px[i * 4 + 2] = clamp255(v - 6)
    })
    const rows = 4
    const rh = S / rows
    for (let r = 0; r < rows; r++) {
      let x = -rand() * 60
      while (x < S) {
        const w = 50 + rand() * 70
        const t = (rand() - 0.5) * 30
        g.fillStyle = `rgba(${clamp255(160 + t)},${clamp255(154 + t)},${clamp255(142 + t)},0.55)`
        g.fillRect(x + 2, r * rh + 2, w - 4, rh - 4)
        g.fillStyle = 'rgba(40,36,30,0.55)'
        g.fillRect(x, r * rh, 2, rh)
        x += w
      }
      g.fillStyle = 'rgba(40,36,30,0.6)'
      g.fillRect(0, r * rh, S, 2)
    }
    for (let k = 0; k < 10; k++) blotch(g, S, rand() * S, rand() * S, 10 + rand() * 30, 'rgba(60,64,50,A)', 0.2)
    return { c }
  },
  awning: () => {
    const n = fbmField(S, 211, 8, 4)
    const { c } = field((x, y, i, px) => {
      const v = 238 + (n[i] - 0.5) * 30 - (y / S) * 18
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v - 3)
      px[i * 4 + 2] = clamp255(v - 10)
      void x
    })
    const alpha = new Uint8Array(S * S)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) alpha[y * S + x] = Math.floor((x / S) * 8) % 2 ? 0 : 255
    return { c, alpha }
  },
  grass: () => {
    const n = fbmField(S, 221, 4, 5)
    const f = fbmField(S, 222, 64, 2)
    const rand = mulberry32(223)
    const { c, g } = field((_x, _y, i, px) => {
      const k = 0.75 + n[i] * 0.4 + (f[i] - 0.5) * 0.3
      px[i * 4] = clamp255(96 * k)
      px[i * 4 + 1] = clamp255(132 * k)
      px[i * 4 + 2] = clamp255(62 * k)
    })
    for (let k = 0; k < 2600; k++) {
      const l = rand()
      g.fillStyle = l < 0.5 ? `rgba(150,170,90,${0.25 + rand() * 0.3})` : `rgba(40,70,30,${0.25 + rand() * 0.3})`
      g.fillRect(rand() * S, rand() * S, 1, 2 + rand() * 3)
    }
    for (let k = 0; k < 8; k++) blotch(g, S, rand() * S, rand() * S, 14 + rand() * 30, 'rgba(150,130,80,A)', 0.25)
    return { c }
  },
  soil: () => {
    const n = fbmField(S, 231, 6, 5)
    const f = fbmField(S, 232, 64, 2)
    const rand = mulberry32(233)
    const { c, g } = field((_x, _y, i, px) => {
      const k = 0.8 + n[i] * 0.35 + (f[i] - 0.5) * 0.25
      px[i * 4] = clamp255(166 * k)
      px[i * 4 + 1] = clamp255(132 * k)
      px[i * 4 + 2] = clamp255(98 * k)
    })
    for (let k = 0; k < 1800; k++) {
      const l = 90 + rand() * 120
      g.fillStyle = `rgba(${l},${l * 0.9},${l * 0.8},${0.3 + rand() * 0.4})`
      const s = 1 + rand() * 2.5
      g.fillRect(rand() * S, rand() * S, s, s)
    }
    return { c }
  },
  hedge: () => {
    const { c, g } = canvas(S, S)
    g.fillStyle = '#2c4a26'
    g.fillRect(0, 0, S, S)
    const l = img(leafTexture())
    g.globalAlpha = 0.9
    g.drawImage(l, 0, 0, S, S)
    g.globalAlpha = 0.6
    g.drawImage(l, S / 3, S / 5, S, S)
    g.drawImage(l, -S + S / 3, S / 5, S, S)
    g.globalAlpha = 1
    return { c }
  },
  tiles: () => {
    const n = fbmField(S, 241, 8, 4)
    const rand = mulberry32(242)
    const { c, g } = field((_x, _y, i, px) => {
      const v = 215 + (n[i] - 0.5) * 20
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v - 4)
      px[i * 4 + 2] = clamp255(v - 10)
    })
    const k = 4
    const t = S / k
    for (let a = 0; a < k; a++)
      for (let b = 0; b < k; b++) {
        const d = (rand() - 0.5) * 18 + ((a + b) % 2 ? -14 : 0)
        g.fillStyle = `rgba(${clamp255(200 + d)},${clamp255(194 + d)},${clamp255(184 + d)},0.6)`
        g.fillRect(a * t + 2, b * t + 2, t - 4, t - 4)
      }
    g.fillStyle = 'rgba(90,84,76,0.7)'
    for (let a = 0; a <= k; a++) {
      g.fillRect(a * t - 1, 0, 2, S)
      g.fillRect(0, a * t - 1, S, 2)
    }
    return { c }
  },
  curtain: () => {
    // glass curtain wall: 2 panels × 2 floors per tile (tile = 3 m × 7.2 m in use), mullions, spandrels
    const rand = mulberry32(251)
    const { c, g } = canvas(S, S)
    const alpha = new Uint8Array(S * S).fill(255)
    const cols = 2
    const rows = 2
    const cw = S / cols
    const rh = S / rows
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        const t = (rand() - 0.5) * 22
        const grad = g.createLinearGradient(0, r * rh, 0, r * rh + rh)
        grad.addColorStop(0, `rgb(${clamp255(70 + t)},${clamp255(96 + t)},${clamp255(112 + t)})`)
        grad.addColorStop(1, `rgb(${clamp255(40 + t)},${clamp255(58 + t)},${clamp255(70 + t)})`)
        g.fillStyle = grad
        g.fillRect(k * cw, r * rh, cw, rh)
        if (rand() < 0.45) {
          const y0 = Math.floor(r * rh + rh * 0.18)
          const y1 = Math.floor(r * rh + rh * 0.86)
          for (let y = y0; y < y1; y++) for (let x = k * cw + 6; x < (k + 1) * cw - 6; x++) alpha[(S - 1 - y) * S + x] = 0
        }
      }
    for (let r = 0; r < rows; r++) {
      g.fillStyle = '#3a4046'
      g.fillRect(0, r * rh + rh - 22, S, 22)
      g.fillStyle = '#c3c7ca'
      g.fillRect(0, r * rh + rh - 24, S, 3)
    }
    g.fillStyle = '#b9bdc0'
    for (let k = 0; k <= cols; k++) g.fillRect(k * cw - 3, 0, 6, S)
    return { c, alpha }
  },
  windows: () => {
    // a generic facade: 4 windows × 2 floors per tile on a white wall (tinted by the part colour)
    const rand = mulberry32(261)
    const n = fbmField(S, 262, 8, 4)
    const { c, g } = field((_x, _y, i, px) => {
      const v = 232 + (n[i] - 0.5) * 18
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v - 2)
      px[i * 4 + 2] = clamp255(v - 6)
    })
    const alpha = new Uint8Array(S * S).fill(255)
    const cols = 4
    const rows = 2
    const cw = S / cols
    const rh = S / rows
    for (let r = 0; r < rows; r++)
      for (let k = 0; k < cols; k++) {
        const x0 = k * cw + cw * 0.2
        const x1 = k * cw + cw * 0.8
        const y0 = r * rh + rh * 0.2
        const y1 = r * rh + rh * 0.72
        g.fillStyle = 'rgba(0,0,0,0.25)'
        g.fillRect(x0 - 3, y0 - 6, x1 - x0 + 6, 6) // chajja shadow
        g.fillStyle = '#e8e6e0'
        g.fillRect(x0 - 3, y0 - 3, x1 - x0 + 6, y1 - y0 + 6)
        const grad = g.createLinearGradient(0, y0, 0, y1)
        grad.addColorStop(0, '#5f7684')
        grad.addColorStop(1, '#27323a')
        g.fillStyle = grad
        g.fillRect(x0, y0, x1 - x0, y1 - y0)
        g.fillStyle = '#d9d6cf'
        g.fillRect((x0 + x1) / 2 - 1.5, y0, 3, y1 - y0)
        g.fillRect(x0 - 5, y1 + 2, x1 - x0 + 10, 4) // sill
        if (rand() < 0.5)
          for (let y = Math.floor(y0); y < y1; y++) for (let x = Math.floor(x0); x < x1; x++) alpha[(S - 1 - y) * S + x] = 0
      }
    return { c, alpha }
  },
  asbestos: () => {
    const n = fbmField(S, 271, 6, 5)
    const rand = mulberry32(272)
    const { c, g } = field((x, y, i, px) => {
      const rib = Math.sin((x / S) * Math.PI * 2 * 10)
      const v = 168 + rib * 22 + (n[i] - 0.5) * 34 - Math.max(0, n[i] - 0.65) * 120
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v + 1)
      px[i * 4 + 2] = clamp255(v - 2)
      void y
    })
    for (let k = 0; k < 8; k++) blotch(g, S, rand() * S, rand() * S, 12 + rand() * 30, 'rgba(70,80,50,A)', 0.3) // moss
    g.fillStyle = 'rgba(60,60,58,0.5)'
    g.fillRect(0, S / 2 - 1, S, 2)
    g.fillRect(0, S - 2, S, 2)
    return { c }
  },
  jali: () => {
    const { c, g } = field((x, y, i, px) => {
      // diamond lattice: stone bars around dark openings
      const u = ((x + y) % 32) - 16
      const v = ((x - y + 512) % 32) - 16
      const bar = Math.abs(u) < 3 || Math.abs(v) < 3
      const k = bar ? 200 : 46
      px[i * 4] = k
      px[i * 4 + 1] = k - 4
      px[i * 4 + 2] = k - 12
      void i
    })
    void g
    return { c }
  },
  sculpt: () => {
    // gopuram tier: a row of niches with sculpted figures, cornice bands (white base, tinted per tier)
    const rand = mulberry32(281)
    const n = fbmField(S, 282, 8, 4)
    const { c, g } = field((_x, _y, i, px) => {
      const v = 228 + (n[i] - 0.5) * 30
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v - 4)
      px[i * 4 + 2] = clamp255(v - 12)
    })
    const pal = ['#c9503c', '#3b7fb8', '#e0b13a', '#4f9a5a', '#d07a9a', '#8a5ab0']
    // cornice bands
    g.fillStyle = 'rgba(120,90,60,0.55)'
    g.fillRect(0, 0, S, 16)
    g.fillRect(0, S - 20, S, 20)
    g.fillStyle = 'rgba(255,255,255,0.5)'
    g.fillRect(0, 16, S, 4)
    for (let k = 0; k < 4; k++) {
      const x0 = k * 64 + 10
      // arched niche
      g.fillStyle = 'rgba(70,50,40,0.75)'
      g.beginPath()
      g.moveTo(x0, S - 30)
      g.lineTo(x0, 70)
      g.quadraticCurveTo(x0 + 22, 34, x0 + 44, 70)
      g.lineTo(x0 + 44, S - 30)
      g.closePath()
      g.fill()
      // a figure in it
      g.fillStyle = pal[(rand() * pal.length) | 0]
      g.beginPath()
      g.ellipse(x0 + 22, 98, 9, 10, 0, 0, Math.PI * 2)
      g.fill()
      g.fillRect(x0 + 10, 108, 24, 70)
      g.fillStyle = pal[(rand() * pal.length) | 0]
      g.fillRect(x0 + 8, 150, 28, 46)
      // pilaster between niches
      g.fillStyle = 'rgba(255,240,210,0.7)'
      g.fillRect(x0 + 48, 30, 8, S - 60)
    }
    return { c }
  },
  marble: () => {
    const n = fbmField(S, 291, 4, 6)
    const rand = mulberry32(292)
    const { c, g } = field((_x, _y, i, px) => {
      const v = 238 + (n[i] - 0.5) * 16
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v - 1)
      px[i * 4 + 2] = clamp255(v - 4)
    })
    for (let k = 0; k < 14; k++) crack(g, rand, rand() * S, rand() * S, 30 + rand() * 50, `rgba(140,140,150,${0.25 + rand() * 0.3})`, 1 + rand())
    return { c }
  },
  ballast: () => {
    const rand = mulberry32(301)
    const n = fbmField(S, 302, 16, 3)
    const { c, g } = field((_x, _y, i, px) => {
      const v = 120 + (n[i] - 0.5) * 60
      px[i * 4] = clamp255(v)
      px[i * 4 + 1] = clamp255(v - 3)
      px[i * 4 + 2] = clamp255(v - 6)
    })
    for (let k = 0; k < 2200; k++) {
      const l = 70 + rand() * 120
      g.fillStyle = `rgba(${l},${l},${l - 5},0.7)`
      g.beginPath()
      g.ellipse(rand() * S, rand() * S, 1.5 + rand() * 2.5, 1 + rand() * 2, rand() * 3, 0, Math.PI * 2)
      g.fill()
    }
    return { c }
  },
}

let ARRAY: THREE.DataArrayTexture | null = null

/** The shared layer texture (built on first use). */
export function cityLayers(): THREE.DataArrayTexture {
  if (ARRAY) return ARRAY
  const data = new Uint8Array(S * S * 4 * N)
  for (const [name, idx] of Object.entries(LAYER) as [LayerName, number][]) {
    const { c, alpha } = PAINTERS[name]()
    const px = c.getContext('2d')!.getImageData(0, 0, S, S).data
    const base = idx * S * S * 4
    // canvas row 0 is the top: store it at v = 1 (last row), like a flipped CanvasTexture
    for (let y = 0; y < S; y++) {
      const src = (S - 1 - y) * S * 4
      const dst = base + y * S * 4
      for (let x = 0; x < S * 4; x += 4) {
        data[dst + x] = px[src + x]
        data[dst + x + 1] = px[src + x + 1]
        data[dst + x + 2] = px[src + x + 2]
        data[dst + x + 3] = alpha ? alpha[y * S + x / 4] : 255
      }
    }
  }
  const t = new THREE.DataArrayTexture(data, S, S, N)
  t.format = THREE.RGBAFormat
  t.type = THREE.UnsignedByteType
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  t.anisotropy = 8
  t.needsUpdate = true
  ARRAY = t
  return t
}
