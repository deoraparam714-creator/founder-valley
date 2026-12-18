/**
 * Procedural canvas textures for the home interiors. Generated once per key and cached for the session.
 * All are tileable-ish and meant to be sampled with world-space UVs (see kit.ts), so `size` is the
 * world size one texture repeat covers.
 */
import * as THREE from 'three'

const cache = new Map<string, THREE.CanvasTexture>()

function rng(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function canvas(w: number, h = w) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  return [c, c.getContext('2d')!] as const
}

function finish(key: string, c: HTMLCanvasElement, color = true) {
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.anisotropy = 4
  if (color) t.colorSpace = THREE.SRGBColorSpace
  cache.set(key, t)
  return t
}

/** Low-frequency blotches + fine speckle over the whole canvas (wraps at the edges). */
function noise(g: CanvasRenderingContext2D, w: number, h: number, r: () => number, amt: number, dark = '0,0,0', light = '255,255,255') {
  for (let i = 0; i < 70; i++) {
    const x = r() * w
    const y = r() * h
    const rad = (0.08 + r() * 0.25) * w
    const col = r() < 0.5 ? dark : light
    for (const [ox, oy] of [[0, 0], [w, 0], [-w, 0], [0, h], [0, -h]]) {
      const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, rad)
      gr.addColorStop(0, `rgba(${col},${amt * (0.4 + r() * 0.6)})`)
      gr.addColorStop(1, `rgba(${col},0)`)
      g.fillStyle = gr
      g.fillRect(x + ox - rad, y + oy - rad, rad * 2, rad * 2)
    }
  }
  const img = g.getImageData(0, 0, w, h)
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (r() - 0.5) * 22 * amt * 4
    img.data[i] += n
    img.data[i + 1] += n
    img.data[i + 2] += n
  }
  g.putImageData(img, 0, 0)
}

export interface TileOpts {
  base: string
  grout: string
  /** tiles per texture edge */
  n: number
  vary?: number
  speckle?: boolean
  /** mosaic chips (old terrazzo-like PG floors) */
  chips?: string[]
}

export function tileTexture(key: string, o: TileOpts) {
  const k = 'tile:' + key
  if (cache.has(k)) return cache.get(k)!
  const S = 512
  const [c, g] = canvas(S)
  const r = rng(key.length * 977 + o.n)
  const cell = S / o.n
  const gw = Math.max(2, Math.round(S / 256))
  g.fillStyle = o.grout
  g.fillRect(0, 0, S, S)
  for (let i = 0; i < o.n; i++)
    for (let j = 0; j < o.n; j++) {
      g.fillStyle = o.base
      g.fillRect(i * cell + gw / 2, j * cell + gw / 2, cell - gw, cell - gw)
      const v = (r() - 0.5) * (o.vary ?? 0.08)
      g.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`
      g.fillRect(i * cell + gw / 2, j * cell + gw / 2, cell - gw, cell - gw)
      // soft sheen gradient across each tile
      const gr = g.createLinearGradient(i * cell, j * cell, (i + 1) * cell, (j + 1) * cell)
      gr.addColorStop(0, 'rgba(255,255,255,0.05)')
      gr.addColorStop(1, 'rgba(0,0,0,0.05)')
      g.fillStyle = gr
      g.fillRect(i * cell + gw / 2, j * cell + gw / 2, cell - gw, cell - gw)
    }
  if (o.chips) {
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = o.chips[Math.floor(r() * o.chips.length)]
      const s = 1 + r() * 3.5
      g.fillRect(r() * S, r() * S, s, s * (0.6 + r()))
    }
  }
  if (o.speckle) {
    for (let i = 0; i < 1800; i++) {
      g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${0.05 + r() * 0.12})`
      g.fillRect(r() * S, r() * S, 1.5, 1.5)
    }
  }
  noise(g, S, S, r, 0.05)
  return finish(k, c)
}

export interface PlasterOpts {
  base: string
  /** damp stains creeping up from the floor and from the ceiling corner */
  stains?: number
  /** patches where the top coat has peeled to an older colour */
  peel?: string
  amt?: number
}

export function plasterTexture(key: string, o: PlasterOpts) {
  const k = 'plaster:' + key
  if (cache.has(k)) return cache.get(k)!
  const S = 512
  const [c, g] = canvas(S)
  const r = rng(key.length * 131 + 7)
  g.fillStyle = o.base
  g.fillRect(0, 0, S, S)
  noise(g, S, S, r, o.amt ?? 0.06)
  if (o.stains) {
    for (let i = 0; i < 9 * o.stains; i++) {
      const x = r() * S
      const y = r() * S
      const rad = 20 + r() * 70
      const gr = g.createRadialGradient(x, y, 0, x, y, rad)
      gr.addColorStop(0, 'rgba(90,75,40,0.16)')
      gr.addColorStop(0.7, 'rgba(90,75,40,0.08)')
      gr.addColorStop(1, 'rgba(90,75,40,0)')
      g.fillStyle = gr
      g.beginPath()
      g.ellipse(x, y, rad, rad * (0.5 + r() * 0.8), r() * 3, 0, Math.PI * 2)
      g.fill()
    }
  }
  if (o.peel) {
    for (let i = 0; i < 7; i++) {
      const x = r() * S
      const y = r() * S
      g.fillStyle = o.peel
      g.beginPath()
      const pts = 9
      for (let p = 0; p < pts; p++) {
        const a = (p / pts) * Math.PI * 2
        const rr = (8 + r() * 26) * (0.6 + r() * 0.6)
        const px = x + Math.cos(a) * rr
        const py = y + Math.sin(a) * rr * 0.7
        if (p) g.lineTo(px, py)
        else g.moveTo(px, py)
      }
      g.closePath()
      g.fill()
      g.strokeStyle = 'rgba(40,30,20,0.35)'
      g.lineWidth = 1.2
      g.stroke()
    }
  }
  return finish(k, c)
}

export function woodTexture(key: string, o: { base: string; dark: string; planks?: number; vertical?: boolean }) {
  const k = 'wood:' + key
  if (cache.has(k)) return cache.get(k)!
  const S = 512
  const [c, g] = canvas(S)
  const r = rng(key.length * 53 + 3)
  g.fillStyle = o.base
  g.fillRect(0, 0, S, S)
  const planks = o.planks ?? 1
  const pw = S / planks
  for (let p = 0; p < planks; p++) {
    const tone = (r() - 0.5) * 0.14
    g.fillStyle = tone > 0 ? `rgba(255,240,220,${tone})` : `rgba(30,15,5,${-tone})`
    g.fillRect(0, p * pw, S, pw)
    // grain lines: long wavy strokes
    for (let i = 0; i < 26; i++) {
      const y0 = p * pw + r() * pw
      g.strokeStyle = `rgba(${o.dark},${0.08 + r() * 0.22})`
      g.lineWidth = 0.6 + r() * 1.8
      g.beginPath()
      const ph = r() * 6
      const amp = 1 + r() * 3
      for (let x = 0; x <= S; x += 16) {
        const y = y0 + Math.sin(x * 0.012 + ph) * amp + Math.sin(x * 0.05 + ph * 2) * 0.6
        if (x) g.lineTo(x, y)
        else g.moveTo(x, y)
      }
      g.stroke()
    }
    // a knot now and then
    if (r() < 0.5) {
      const x = r() * S
      const y = p * pw + pw * (0.3 + r() * 0.4)
      for (let k2 = 0; k2 < 4; k2++) {
        g.strokeStyle = `rgba(${o.dark},${0.25 - k2 * 0.05})`
        g.beginPath()
        g.ellipse(x, y, 5 + k2 * 4, 2 + k2 * 2, 0, 0, Math.PI * 2)
        g.stroke()
      }
    }
    if (planks > 1) {
      g.fillStyle = `rgba(${o.dark},0.55)`
      g.fillRect(0, p * pw, S, 1.5)
      // staggered butt joints
      const jx = r() * S
      g.fillRect(jx, p * pw, 1.5, pw)
    }
  }
  if (o.vertical) {
    const [c2, g2] = canvas(S)
    g2.translate(S / 2, S / 2)
    g2.rotate(Math.PI / 2)
    g2.drawImage(c, -S / 2, -S / 2)
    return finish(k, c2)
  }
  return finish(k, c)
}

export function fabricTexture(key: string, o: { base: string; check?: string; stripes?: string; n?: number }) {
  const k = 'fabric:' + key
  if (cache.has(k)) return cache.get(k)!
  const S = 256
  const [c, g] = canvas(S)
  const r = rng(key.length * 17 + 11)
  g.fillStyle = o.base
  g.fillRect(0, 0, S, S)
  const n = o.n ?? 8
  const cw = S / n
  if (o.check) {
    g.fillStyle = o.check
    g.globalAlpha = 0.45
    for (let i = 0; i < n; i += 2) {
      g.fillRect(i * cw, 0, cw, S)
      g.fillRect(0, i * cw, S, cw)
    }
    g.globalAlpha = 1
  }
  if (o.stripes) {
    g.fillStyle = o.stripes
    for (let i = 0; i < n; i++) g.fillRect(0, i * cw, S, cw * 0.18)
  }
  // weave
  for (let y = 0; y < S; y += 2) {
    g.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.04})`
    g.fillRect(0, y, S, 1)
  }
  for (let x = 0; x < S; x += 2) {
    g.fillStyle = `rgba(255,255,255,${0.02 + r() * 0.03})`
    g.fillRect(x, 0, 1, S)
  }
  return finish(k, c)
}

export function stoneTexture(key: string, o: { base: string; joint: string }) {
  const k = 'stone:' + key
  if (cache.has(k)) return cache.get(k)!
  const S = 512
  const [c, g] = canvas(S)
  const r = rng(key.length * 71 + 5)
  g.fillStyle = o.joint
  g.fillRect(0, 0, S, S)
  const rows = 9
  const rh = S / rows
  for (let row = 0; row < rows; row++) {
    let x = -r() * 60
    while (x < S) {
      const w = 40 + r() * 90
      const t = (r() - 0.5) * 0.3
      g.fillStyle = o.base
      g.fillRect(x + 2, row * rh + 2, w - 4, rh - 4)
      g.fillStyle = t > 0 ? `rgba(255,245,230,${t})` : `rgba(20,15,10,${-t})`
      g.fillRect(x + 2, row * rh + 2, w - 4, rh - 4)
      x += w
    }
  }
  noise(g, S, S, r, 0.08)
  return finish(k, c)
}

/** Night skyline seen through the windows: dusk-blue sky, dark towers, lit windows, sodium streetlights. */
export function cityNightTexture(key: string, o: { towers?: number; seed?: number } = {}) {
  const k = 'city:' + key
  if (cache.has(k)) return cache.get(k)!
  const W = 1024
  const H = 512
  const [c, g] = canvas(W, H)
  const r = rng(o.seed ?? 42)
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#060b1c')
  sky.addColorStop(0.55, '#14214a')
  sky.addColorStop(0.8, '#2a2c55')
  sky.addColorStop(1, '#3d2f4a')
  g.fillStyle = sky
  g.fillRect(0, 0, W, H)
  // stars, faint
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `rgba(220,230,255,${0.2 + r() * 0.4})`
    g.fillRect(r() * W, r() * H * 0.45, 1, 1)
  }
  // moon
  const mg = g.createRadialGradient(W * 0.78, H * 0.18, 0, W * 0.78, H * 0.18, 60)
  mg.addColorStop(0, 'rgba(255,248,230,0.95)')
  mg.addColorStop(0.18, 'rgba(255,248,230,0.85)')
  mg.addColorStop(0.22, 'rgba(200,210,255,0.15)')
  mg.addColorStop(1, 'rgba(200,210,255,0)')
  g.fillStyle = mg
  g.fillRect(W * 0.78 - 60, H * 0.18 - 60, 120, 120)
  // layers of buildings: far (hazy) to near (dark)
  const layers = [
    { y: 0.5, hmin: 0.05, hmax: 0.3, col: '#1b2244', lit: 0.25 },
    { y: 0.62, hmin: 0.06, hmax: 0.36, col: '#121733', lit: 0.35 },
    { y: 0.78, hmin: 0.04, hmax: 0.22, col: '#0a0d1f', lit: 0.45 },
  ]
  for (const L of layers) {
    let x = 0
    while (x < W) {
      const bw = 18 + r() * 60
      const bh = H * (L.hmin + r() * (L.hmax - L.hmin)) * (o.towers ?? 1)
      const top = H * L.y - bh
      g.fillStyle = L.col
      g.fillRect(x, top, bw, H - top)
      // windows
      for (let wy = top + 5; wy < H * 0.98; wy += 7) {
        for (let wx = x + 3; wx < x + bw - 3; wx += 6) {
          if (r() < L.lit) {
            const warm = r() < 0.7
            g.fillStyle = warm ? `rgba(255,${190 + r() * 40},${110 + r() * 60},${0.45 + r() * 0.5})` : `rgba(190,220,255,${0.4 + r() * 0.4})`
            g.fillRect(wx, wy, 2.5, 3.5)
          }
        }
      }
      // red aviation light on tall towers
      if (bh > H * 0.28) {
        g.fillStyle = 'rgba(255,60,50,0.9)'
        g.fillRect(x + bw / 2 - 1.5, top - 3, 3, 3)
      }
      x += bw + r() * 6
    }
  }
  // street glow at the bottom
  const sg = g.createLinearGradient(0, H * 0.85, 0, H)
  sg.addColorStop(0, 'rgba(255,150,60,0)')
  sg.addColorStop(1, 'rgba(255,150,60,0.35)')
  g.fillStyle = sg
  g.fillRect(0, H * 0.85, W, H * 0.15)
  for (let i = 0; i < 40; i++) {
    const x = r() * W
    const y = H * (0.86 + r() * 0.12)
    const gr = g.createRadialGradient(x, y, 0, x, y, 6 + r() * 8)
    gr.addColorStop(0, 'rgba(255,200,120,0.95)')
    gr.addColorStop(1, 'rgba(255,160,60,0)')
    g.fillStyle = gr
    g.fillRect(x - 14, y - 14, 28, 28)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = THREE.RepeatWrapping
  cache.set(k, t)
  return t
}

/** A soft round glow sprite (smoke puffs, lamp halos). */
export function glowTexture() {
  const k = 'glow'
  if (cache.has(k)) return cache.get(k)!
  const S = 64
  const [c, g] = canvas(S)
  const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
  gr.addColorStop(0, 'rgba(255,255,255,1)')
  gr.addColorStop(0.4, 'rgba(255,255,255,0.4)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, S, S)
  const t = new THREE.CanvasTexture(c)
  cache.set(k, t)
  return t
}

/** Screen glow for laptops/TVs: a dim UI with a few bright bars. */
export function screenTexture(key: string, o: { bg: string; fg: string }) {
  const k = 'screen:' + key
  if (cache.has(k)) return cache.get(k)!
  const W = 128
  const H = 80
  const [c, g] = canvas(W, H)
  const r = rng(key.length * 7)
  g.fillStyle = o.bg
  g.fillRect(0, 0, W, H)
  g.fillStyle = o.fg
  for (let y = 8; y < H - 6; y += 6) {
    g.globalAlpha = 0.35 + r() * 0.5
    g.fillRect(8 + (r() < 0.3 ? 8 : 0), y, 20 + r() * 80, 2.5)
  }
  g.globalAlpha = 1
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  cache.set(k, t)
  return t
}
