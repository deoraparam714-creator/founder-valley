/** Small procedural canvas textures for the founder (fabric grain, denim, hair, screens, smoke). Built lazily, cached. */
import * as THREE from 'three'

const cache = new Map<string, THREE.Texture>()

function make(key: string, size: number, draw: (c: CanvasRenderingContext2D, s: number) => void, opts: { srgb?: boolean; repeat?: [number, number] } = {}) {
  const hit = cache.get(key)
  if (hit) return hit
  const cv = document.createElement('canvas')
  cv.width = cv.height = size
  const c = cv.getContext('2d')!
  draw(c, size)
  const t = new THREE.CanvasTexture(cv)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (opts.repeat) t.repeat.set(opts.repeat[0], opts.repeat[1])
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  t.needsUpdate = true
  cache.set(key, t)
  return t
}

/** deterministic pseudo-random */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function grain(c: CanvasRenderingContext2D, s: number, lo: number, hi: number, seed: number) {
  const img = c.getImageData(0, 0, s, s)
  const r = rng(seed)
  for (let i = 0; i < img.data.length; i += 4) {
    const k = lo + (hi - lo) * r()
    img.data[i] = Math.min(255, img.data[i] * k)
    img.data[i + 1] = Math.min(255, img.data[i + 1] * k)
    img.data[i + 2] = Math.min(255, img.data[i + 2] * k)
  }
  c.putImageData(img, 0, 0)
}

/** Brushed fleece / cotton: soft mottling. Multiplies the material colour (near-white). */
export function fleeceTex() {
  return make(
    'fleece',
    128,
    (c, s) => {
      c.fillStyle = '#f2f2f2'
      c.fillRect(0, 0, s, s)
      const r = rng(7)
      for (let i = 0; i < 260; i++) {
        const v = 200 + Math.floor(r() * 55)
        c.fillStyle = `rgba(${v},${v},${v},0.35)`
        c.beginPath()
        c.arc(r() * s, r() * s, 2 + r() * 7, 0, Math.PI * 2)
        c.fill()
      }
      grain(c, s, 0.9, 1.04, 11)
    },
    { repeat: [3, 3] },
  )
}

/** Fine woven cotton/wool: crosshatch. */
export function weaveTex() {
  return make(
    'weave',
    64,
    (c, s) => {
      c.fillStyle = '#f4f4f4'
      c.fillRect(0, 0, s, s)
      for (let i = 0; i < s; i += 2) {
        c.fillStyle = i % 4 ? 'rgba(0,0,0,0.05)' : 'rgba(0,0,0,0.09)'
        c.fillRect(i, 0, 1, s)
        c.fillStyle = 'rgba(0,0,0,0.045)'
        c.fillRect(0, i, s, 1)
      }
      grain(c, s, 0.93, 1.03, 5)
    },
    { repeat: [6, 6] },
  )
}

/** Denim twill: diagonal ribs with slub. */
export function denimTex() {
  return make(
    'denim',
    128,
    (c, s) => {
      c.fillStyle = '#eef0f4'
      c.fillRect(0, 0, s, s)
      c.lineWidth = 1.2
      for (let i = -s; i < s * 2; i += 3) {
        c.strokeStyle = `rgba(20,25,40,${0.1 + ((i * 7) % 5) * 0.02})`
        c.beginPath()
        c.moveTo(i, 0)
        c.lineTo(i + s * 0.5, s)
        c.stroke()
      }
      const r = rng(3)
      for (let i = 0; i < 90; i++) {
        c.fillStyle = `rgba(255,255,255,${0.08 + r() * 0.12})`
        c.fillRect(r() * s, r() * s, 1 + r() * 2, 4 + r() * 14)
      }
      grain(c, s, 0.9, 1.05, 9)
    },
    { repeat: [3, 3] },
  )
}

/** Knit rib (cuffs, waistbands, collars). */
export function ribTex() {
  return make(
    'rib',
    32,
    (c, s) => {
      c.fillStyle = '#f0f0f0'
      c.fillRect(0, 0, s, s)
      for (let i = 0; i < s; i += 4) {
        c.fillStyle = 'rgba(0,0,0,0.16)'
        c.fillRect(i, 0, 1.5, s)
      }
    },
    { repeat: [12, 1] },
  )
}

/** Hair: dark strands running along v. */
export function hairTex() {
  return make(
    'hair',
    128,
    (c, s) => {
      c.fillStyle = '#d8d8d8'
      c.fillRect(0, 0, s, s)
      const r = rng(21)
      for (let i = 0; i < 700; i++) {
        const x = r() * s
        const v = Math.floor(120 + r() * 135)
        c.strokeStyle = `rgba(${v},${v},${v},0.6)`
        c.lineWidth = 0.6 + r()
        c.beginPath()
        c.moveTo(x, r() * s)
        c.lineTo(x + (r() - 0.5) * 6, r() * s)
        c.stroke()
      }
    },
    { repeat: [6, 2] },
  )
}

/** Soft skin mottling (very subtle). */
export function skinTex() {
  return make(
    'skin',
    64,
    (c, s) => {
      c.fillStyle = '#ffffff'
      c.fillRect(0, 0, s, s)
      const r = rng(31)
      for (let i = 0; i < 90; i++) {
        c.fillStyle = `rgba(${150 + r() * 60},${110 + r() * 50},${100 + r() * 40},0.06)`
        c.beginPath()
        c.arc(r() * s, r() * s, 2 + r() * 6, 0, Math.PI * 2)
        c.fill()
      }
      grain(c, s, 0.96, 1.02, 33)
    },
    { repeat: [2, 2] },
  )
}

/** Soft round puff for smoke sprites. */
export function puffTex() {
  return make(
    'puff',
    64,
    (c, s) => {
      const g = c.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
      g.addColorStop(0, 'rgba(255,255,255,0.85)')
      g.addColorStop(0.4, 'rgba(255,255,255,0.35)')
      g.addColorStop(1, 'rgba(255,255,255,0)')
      c.fillStyle = g
      c.fillRect(0, 0, s, s)
    },
  )
}

/** Phone screen: a scrolling social feed (texture offset animates it). Tier 0 gets a cracked overlay. */
export function phoneScreenTex(cracked: boolean) {
  return make(`phone-${cracked}`, 128, (c, s) => {
    c.fillStyle = '#10141c'
    c.fillRect(0, 0, s, s)
    const r = rng(cracked ? 4 : 8)
    let y = 2
    while (y < s) {
      const h = 18 + Math.floor(r() * 26)
      c.fillStyle = ['#2d6cdf', '#e0644f', '#3fb68b', '#c9a227', '#8a5cd6'][Math.floor(r() * 5)]
      c.globalAlpha = 0.85
      c.fillRect(8, y, s - 16, h * 0.62)
      c.globalAlpha = 1
      c.fillStyle = '#c8ccd6'
      c.fillRect(8, y + h * 0.68, (s - 16) * (0.4 + r() * 0.5), 3)
      c.fillRect(8, y + h * 0.68 + 6, (s - 16) * (0.3 + r() * 0.4), 3)
      y += h + 10
    }
    if (cracked) {
      c.strokeStyle = 'rgba(235,240,255,0.8)'
      c.lineWidth = 1
      const cx = s * 0.7
      const cy = s * 0.25
      for (let k = 0; k < 9; k++) {
        c.beginPath()
        c.moveTo(cx, cy)
        let px = cx
        let py = cy
        const a = (k / 9) * Math.PI * 2 + r()
        for (let st = 0; st < 4; st++) {
          px += Math.cos(a + (r() - 0.5)) * 14
          py += Math.sin(a + (r() - 0.5)) * 14
          c.lineTo(px, py)
        }
        c.stroke()
      }
    }
  })
}

/** Laptop screen: an editor with coloured code lines. */
export function laptopScreenTex() {
  return make('laptop', 128, (c, s) => {
    c.fillStyle = '#161a22'
    c.fillRect(0, 0, s, s)
    c.fillStyle = '#1f2430'
    c.fillRect(0, 0, 22, s)
    const r = rng(12)
    for (let y = 6; y < s - 4; y += 6) {
      let x = 26 + Math.floor(r() * 3) * 6
      const n = 1 + Math.floor(r() * 4)
      for (let k = 0; k < n; k++) {
        const w = 6 + r() * 26
        c.fillStyle = ['#7fb4ff', '#e9a35b', '#9ad27a', '#d58bd9', '#c9ced8'][Math.floor(r() * 5)]
        c.fillRect(x, y, w, 2.5)
        x += w + 4
        if (x > s - 8) break
      }
    }
  })
}
