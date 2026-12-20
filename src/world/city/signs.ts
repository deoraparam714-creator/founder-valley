/**
 * The city's sign atlas: one 2048² canvas texture holding every painted board in town: shop lightboxes,
 * office logos, apartment name stones, godown boards, green road-name boards, metro station boards and
 * hoardings. Geometry references a board by key and gets its UV rect (sign quads in batch.ts use MAT.sign*).
 *
 * All names are fictional (shops, brands, schools, companies); roads and districts are real public places.
 * The atlas is painted once with fallback fonts and repainted when the web fonts have loaded.
 */
import * as THREE from 'three'
import { hashStr, mulberry32 } from '../../game/rng'
import { ROADS } from './plan'

export type UVRect = readonly [number, number, number, number]

const W = 2048
const H = 2048

// ------------------------------------------------------------------ names (fictional)

export const SHOP_NAMES: [string, string][] = [
  ['Sri Lakshmi Stores', 'PROVISIONS · GENERAL MERCHANTS'],
  ['New Royal Mobiles', 'RECHARGE · ACCESSORIES · REPAIRS'],
  ['Annapoorna Mess', 'MEALS READY · NORTH & SOUTH'],
  ['Ganesh Hardware', 'PAINTS · PIPES · ELECTRICALS'],
  ['Fathima Tailors', 'LADIES & GENTS · ALTERATIONS'],
  ['Sagar Sweets', 'PURE GHEE · CONDIMENTS'],
  ['Balaji Medicals', 'OPEN 24 HOURS · GENERIC MEDICINES'],
  ['Raghavendra Provisions', 'RICE · DAL · OIL'],
  ['Kaveri Electricals', 'FANS · LIGHTS · WIRING'],
  ['Durga Steel Centre', 'UTENSILS · GIFT ARTICLES'],
  ['Noor Footwear', 'CHAPPALS · SHOES · BAGS'],
  ['Udupi Upahar', 'TIFFIN · MEALS · COFFEE'],
  ['Ashirvad Bakery', 'CAKES · PUFFS · BISCUITS'],
  ['Krishna Fancy Store', 'BANGLES · COSMETICS · GIFTS'],
  ['Sai Xerox Centre', 'PRINTOUTS · LAMINATION · DTP'],
  ['Bharath Opticals', 'EYE TESTING FREE'],
  ['Prakash Book Depot', 'TEXT BOOKS · STATIONERY'],
  ['Manjunatha Hair Saloon', 'A/C · UNISEX'],
  ['Amma Mess', 'HOME STYLE FOOD'],
  ['Mysore Pak Corner', 'SWEETS · SAVOURIES'],
  ['Vinayaka Paints', 'ALL COLOURS · MIXING'],
  ['Janata Hotel', 'MEALS · BIRYANI · PAROTTA'],
  ['Kumar Cycle Works', 'PUNCTURE · SERVICE'],
  ['Meenakshi Silks', 'SAREES · DRESS MATERIALS'],
  ['Star Electronics', 'TV · MIXIE · SERVICE'],
  ['Sri Rama Rice Traders', 'WHOLESALE & RETAIL'],
  ['Coorg Spice House', 'COFFEE · PEPPER · HONEY'],
  ['Hanuman Tyres', 'WHEEL ALIGNMENT · BALANCING'],
  ['Friends Juice Bar', 'FRESH JUICE · MILKSHAKES'],
  ['Anand Dry Fruits', 'NUTS · DATES · SPICES'],
  ['Usha Ladies Tailors', 'BLOUSE STITCHING'],
  ['Gowda Vegetables', 'FRESH DAILY'],
  ['Nanda Gokula Dairy', 'MILK · CURD · GHEE'],
  ['Shree Plywood', 'PLY · LAMINATES · DOORS'],
  ['Mehta Cloth Emporium', 'SHIRTING · SUITING'],
  ['Rajdhani Mobiles', 'NEW & USED PHONES'],
  ['Sunrise Pharma', 'CHEMISTS & DRUGGISTS'],
  ['Venus Beauty Parlour', 'BRIDAL MAKEUP · THREADING'],
  ['Al-Ameen Biryani', 'DUM BIRYANI · KEBABS'],
  ['Padma Flower Stall', 'GARLANDS · LOOSE FLOWERS'],
  ['Kamath Coffee Works', 'FRESH GROUND COFFEE'],
  ['Sri Devi Pooja Stores', 'POOJA ITEMS · CAMPHOR'],
]

export const OFFICE_NAMES = [
  'Byteveda',
  'Kolam Labs',
  'Monsoon AI',
  'Tiffin Tech',
  'Saaru Systems',
  'Hoysala Data',
  'Jackfruit Studios',
  'Rasam Robotics',
  'Lattice Works',
  'Peacock Pay',
  'Banyan Cloud',
  'Nimbus Analytics',
  'Rangoli Design Co',
  'Mango Mesh',
  'Kirana Cloud',
  'Filter Labs',
]

export const TOWER_NAMES = ['Meridian Tower', 'Cauvery Centre', 'Sapphire Plaza', 'One Garuda Square', 'Nilgiri Towers', 'Vista Point', 'Lotus Trade Centre', 'Sterling House']

export const APT_NAMES = [
  'Sai Krupa Residency',
  'Lakeview Enclave',
  'Shanthi Nivas',
  'Gokulam Apartments',
  'Silver Oak Residency',
  'Brindavan Heights',
  'Tulsi Enclave',
  'Coconut Grove',
  'Sapthagiri Residency',
  'Palm Meadows Block C',
]

export const GODOWN_NAMES: [string, string][] = [
  ['Sri Balaji Logistics', 'TRANSPORT CONTRACTORS'],
  ['Deccan Cold Storage', 'FRUITS · VEGETABLES'],
  ['Kaveri Agro Traders', 'FERTILISERS · SEEDS'],
  ['Ganesh Transport Co', 'DAILY SERVICE TO MYSURU'],
  ['Shakti Steel Yard', 'TMT BARS · SHEETS'],
  ['Unity Packaging', 'CORRUGATED BOXES'],
  ['Mahadeva Timber Depot', 'TEAK · ROSEWOOD · PLY'],
  ['Sunrise Garments Unit 2', 'EXPORT QUALITY'],
]

export const HOARDINGS: { key: string; head: string; sub: string; bg: string; fg: string; accent: string }[] = [
  { key: 'ad:nimbus', head: 'NIMBUS 5G', sub: 'Faster than Silk Board traffic', bg: '#1d2a6b', fg: '#ffffff', accent: '#4fd1ff' },
  { key: 'ad:silks', head: 'KAVERI SILKS', sub: 'Wedding season sale · 40% off', bg: '#8a1538', fg: '#ffe3a3', accent: '#f2b632' },
  { key: 'ad:dosa', head: 'DOSA EXPRESS', sub: 'Hot and crisp in 10 minutes', bg: '#f2b632', fg: '#4a1d0a', accent: '#c8401c' },
  { key: 'ad:tea', head: 'GREENLEAF TEA', sub: 'Wake up, Bengaluru', bg: '#1f5c3a', fg: '#f6f1df', accent: '#9bd36a' },
  { key: 'ad:courier', head: 'SWIFT COURIER', sub: 'Same day across the city', bg: '#e8e3d6', fg: '#c8102e', accent: '#1d2a6b' },
  { key: 'ad:mall', head: 'LOTUS MALL', sub: 'Mega weekend · MG Road', bg: '#d23a7a', fg: '#ffffff', accent: '#ffd166' },
  { key: 'ad:cinema', head: 'NOW SHOWING', sub: 'Monsoon Love · Galaxy Cinemas', bg: '#141428', fg: '#ffd166', accent: '#ff6b81' },
  { key: 'ad:school', head: 'ADMISSIONS OPEN', sub: 'Sunshine Public School', bg: '#ffcf33', fg: '#16325c', accent: '#2f80c9' },
  { key: 'ad:flats', head: 'SKYVIEW HEIGHTS', sub: '2 and 3 BHK · Possession soon', bg: '#2c3e50', fg: '#ffffff', accent: '#e9c97a' },
  { key: 'ad:bank', head: "BHARAT PEOPLE'S BANK", sub: 'Loans for small business', bg: '#1f5fa8', fg: '#ffffff', accent: '#ffd166' },
  { key: 'ad:gold', head: 'VASUDHA JEWELLERS', sub: 'Pure gold · Honest weight', bg: '#3b1d10', fg: '#f6d47a', accent: '#c8902c' },
  { key: 'ad:coffee', head: 'KAAPI KATTE', sub: 'Filter coffee · 80 Feet Road', bg: '#3a2216', fg: '#ffe6bf', accent: '#f0b070' },
]

/** Bold lightbox colours (bg, fg). */
const SHOP_STYLES: [string, string, string][] = [
  ['#b8232b', '#fffaf0', '#ffe08a'],
  ['#1f4f8a', '#fffaf0', '#ffd166'],
  ['#1f7148', '#fffaf0', '#ffe8b8'],
  ['#c48a12', '#2a1a05', '#3a2a10'],
  ['#4d2a78', '#fff4e6', '#ffd6f0'],
  ['#a3501c', '#fff4e6', '#ffe0b0'],
  ['#f2e8d0', '#b8232b', '#1f4f8a'],
  ['#ffd23f', '#9b1c1c', '#1f2a5c'],
  ['#0f6e74', '#f6fff8', '#ffe28a'],
  ['#e8edf2', '#163b7a', '#c8102e'],
  ['#2b2b2b', '#ffd166', '#f0f0f0'],
  ['#d9480f', '#fff9db', '#fff3bf'],
]

// ------------------------------------------------------------------ atlas

interface Slot {
  key: string
  x: number
  y: number
  w: number
  h: number
}

const SLOTS = new Map<string, Slot>()
let shelfX = 0
let shelfY = 0
let shelfH = 0

function alloc(key: string, w: number, h: number) {
  if (SLOTS.has(key)) return SLOTS.get(key)!
  if (shelfX + w > W) {
    shelfX = 0
    shelfY += shelfH + 2
    shelfH = 0
  }
  if (shelfY + h > H) throw new Error('sign atlas full')
  const s = { key, x: shelfX, y: shelfY, w, h }
  shelfX += w + 2
  shelfH = Math.max(shelfH, h)
  SLOTS.set(key, s)
  return s
}

type Painter = (g: CanvasRenderingContext2D, s: Slot) => void
const PAINTERS = new Map<string, Painter>()

function add(key: string, w: number, h: number, p: Painter) {
  alloc(key, w, h)
  PAINTERS.set(key, p)
}

const SANS = (wt: number, px: number) => `${wt} ${px}px Inter, "Helvetica Neue", Arial, sans-serif`
const SERIF = (wt: number, px: number) => `${wt} ${px}px Fraunces, Georgia, "Times New Roman", serif`

/** Draw text centred at (cx, cy), shrinking the font to fit maxW. */
function fitText(g: CanvasRenderingContext2D, text: string, cx: number, cy: number, maxW: number, px: number, font: (wt: number, px: number) => string, wt: number, spacing = 0) {
  let size = px
  g.font = font(wt, size)
  const measure = () => g.measureText(text).width + spacing * text.length
  while (measure() > maxW && size > 8) {
    size -= 2
    g.font = font(wt, size)
  }
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  if (spacing > 0 && 'letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = `${spacing}px`
  g.fillText(text, cx, cy)
  if ('letterSpacing' in g) (g as unknown as { letterSpacing: string }).letterSpacing = '0px'
}

function grime(g: CanvasRenderingContext2D, s: Slot, seed: number, amt = 1) {
  const rand = mulberry32(seed)
  for (let k = 0; k < 6 * amt; k++) {
    const x = s.x + rand() * s.w
    const y = s.y + rand() * s.h
    const r = 6 + rand() * 26
    const grad = g.createRadialGradient(x, y, 0, x, y, r)
    grad.addColorStop(0, `rgba(40,30,20,${0.12 * amt})`)
    grad.addColorStop(1, 'rgba(40,30,20,0)')
    g.fillStyle = grad
    g.fillRect(x - r, y - r, r * 2, r * 2)
  }
  // streaks from the top edge
  for (let k = 0; k < 5 * amt; k++) {
    const x = s.x + rand() * s.w
    g.fillStyle = `rgba(30,25,20,${0.06 + rand() * 0.08})`
    g.fillRect(x, s.y, 2 + rand() * 4, s.h * (0.3 + rand() * 0.6))
  }
}

function shopSign(name: string, sub: string, style: number, seed: number): Painter {
  return (g, s) => {
    const [bg, fg, fg2] = SHOP_STYLES[style % SHOP_STYLES.length]
    const rand = mulberry32(seed)
    const kind = Math.floor(rand() * 3)
    g.fillStyle = bg
    g.fillRect(s.x, s.y, s.w, s.h)
    if (kind === 1) {
      // painted board: top colour band + border
      g.fillStyle = fg2
      g.fillRect(s.x, s.y, s.w, 7)
      g.fillRect(s.x, s.y + s.h - 7, s.w, 7)
    } else if (kind === 2) {
      // flex banner: gradient + a round logo at the left
      const grad = g.createLinearGradient(s.x, 0, s.x + s.w, 0)
      grad.addColorStop(0, 'rgba(255,255,255,0.18)')
      grad.addColorStop(1, 'rgba(0,0,0,0.15)')
      g.fillStyle = grad
      g.fillRect(s.x, s.y, s.w, s.h)
      g.fillStyle = fg2
      g.beginPath()
      g.arc(s.x + 36, s.y + s.h / 2, 24, 0, Math.PI * 2)
      g.fill()
      g.fillStyle = bg
      g.font = SERIF(900, 28)
      g.textAlign = 'center'
      g.textBaseline = 'middle'
      g.fillText(name[0], s.x + 36, s.y + s.h / 2 + 2)
    }
    g.strokeStyle = 'rgba(0,0,0,0.35)'
    g.lineWidth = 3
    g.strokeRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4)
    const left = kind === 2 ? 68 : 12
    const cx = s.x + left + (s.w - left - 12) / 2
    g.fillStyle = fg
    const serif = rand() < 0.4
    fitText(g, name.toUpperCase(), cx, s.y + s.h * 0.4, s.w - left - 20, 34, serif ? SERIF : SANS, serif ? 900 : 700)
    g.fillStyle = fg2
    fitText(g, sub, cx, s.y + s.h * 0.79, s.w - left - 26, 13, SANS, 600, 1)
    grime(g, s, seed, 0.7)
  }
}

function officeSign(name: string, seed: number): Painter {
  return (g, s) => {
    const rand = mulberry32(seed)
    const dark = rand() < 0.5
    const pal = ['#ff6b4a', '#4fd1c5', '#7c5cff', '#ffd166', '#2bb673', '#ff4f9a']
    const acc = pal[(rand() * pal.length) | 0]
    g.fillStyle = dark ? '#1c2026' : '#f4f4f2'
    g.fillRect(s.x, s.y, s.w, s.h)
    // logo: geometric mark
    const lx = s.x + 40
    const ly = s.y + s.h / 2
    g.fillStyle = acc
    const shape = (rand() * 3) | 0
    g.beginPath()
    if (shape === 0) g.arc(lx, ly, 22, 0, Math.PI * 2)
    else if (shape === 1) {
      g.moveTo(lx, ly - 24)
      g.lineTo(lx + 22, ly + 18)
      g.lineTo(lx - 22, ly + 18)
      g.closePath()
    } else g.rect(lx - 19, ly - 19, 38, 38)
    g.fill()
    g.fillStyle = dark ? '#1c2026' : '#f4f4f2'
    g.beginPath()
    g.arc(lx + 6, ly - 4, 8, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = dark ? '#ffffff' : '#1c2026'
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    let size = 40
    g.font = SANS(700, size)
    while (g.measureText(name.toLowerCase()).width > s.w - 96 && size > 10) {
      size -= 2
      g.font = SANS(700, size)
    }
    g.fillText(name.toLowerCase(), s.x + 76, ly + 2)
  }
}

function aptBoard(name: string): Painter {
  return (g, s) => {
    // black granite name stone with gold serif letters
    const grad = g.createLinearGradient(s.x, s.y, s.x + s.w, s.y + s.h)
    grad.addColorStop(0, '#1b1b1d')
    grad.addColorStop(0.5, '#2a2a2e')
    grad.addColorStop(1, '#151517')
    g.fillStyle = grad
    g.fillRect(s.x, s.y, s.w, s.h)
    g.strokeStyle = '#b8954a'
    g.lineWidth = 2
    g.strokeRect(s.x + 6, s.y + 6, s.w - 12, s.h - 12)
    g.fillStyle = '#e3c27a'
    fitText(g, name.toUpperCase(), s.x + s.w / 2, s.y + s.h / 2 + 2, s.w - 34, 28, SERIF, 700, 2)
  }
}

function godownBoard(name: string, sub: string, seed: number): Painter {
  return (g, s) => {
    const rand = mulberry32(seed)
    g.fillStyle = '#efece4'
    g.fillRect(s.x, s.y, s.w, s.h)
    const ink = rand() < 0.5 ? '#1d3f8a' : '#a01c1c'
    g.fillStyle = ink
    g.fillRect(s.x, s.y, s.w, 8)
    fitText(g, name.toUpperCase(), s.x + s.w / 2, s.y + s.h * 0.45, s.w - 20, 32, SANS, 700)
    g.fillStyle = '#333'
    fitText(g, sub, s.x + s.w / 2, s.y + s.h * 0.8, s.w - 26, 12, SANS, 600, 1)
    grime(g, s, seed, 1.4)
  }
}

function roadBoard(name: string): Painter {
  return (g, s) => {
    g.fillStyle = '#0f6b3a'
    g.fillRect(s.x, s.y, s.w, s.h)
    g.strokeStyle = '#f4f6f2'
    g.lineWidth = 3
    g.strokeRect(s.x + 5, s.y + 5, s.w - 10, s.h - 10)
    g.fillStyle = '#f4f6f2'
    fitText(g, name.toUpperCase(), s.x + s.w / 2, s.y + s.h * 0.44, s.w - 30, 30, SANS, 700, 1)
    g.fillStyle = '#cfe8d8'
    fitText(g, 'BENGALURU', s.x + s.w / 2, s.y + s.h * 0.79, s.w - 40, 11, SANS, 600, 3)
  }
}

function metroBoard(name: string): Painter {
  return (g, s) => {
    g.fillStyle = '#5b2c8a'
    g.fillRect(s.x, s.y, s.w, s.h)
    g.fillStyle = '#ffffff'
    // simple metro roundel
    g.beginPath()
    g.arc(s.x + 36, s.y + s.h / 2, 22, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#5b2c8a'
    g.font = SANS(700, 24)
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText('M', s.x + 36, s.y + s.h / 2 + 2)
    g.fillStyle = '#ffffff'
    fitText(g, name.toUpperCase(), s.x + (s.w + 66) / 2, s.y + s.h * 0.42, s.w - 90, 32, SANS, 700, 1)
    g.fillStyle = '#e2cff5'
    fitText(g, 'PURPLE LINE · METRO', s.x + (s.w + 66) / 2, s.y + s.h * 0.8, s.w - 100, 12, SANS, 600, 2)
  }
}

function hoarding(h: (typeof HOARDINGS)[number], seed: number): Painter {
  return (g, s) => {
    const rand = mulberry32(seed)
    g.fillStyle = h.bg
    g.fillRect(s.x, s.y, s.w, s.h)
    // big accent shape
    g.fillStyle = h.accent
    g.globalAlpha = 0.85
    g.beginPath()
    if (rand() < 0.5) g.arc(s.x + s.w * 0.82, s.y + s.h * 0.45, s.h * 0.42, 0, Math.PI * 2)
    else {
      g.moveTo(s.x + s.w * 0.62, s.y + s.h)
      g.lineTo(s.x + s.w, s.y + s.h * 0.1)
      g.lineTo(s.x + s.w, s.y + s.h)
      g.closePath()
    }
    g.fill()
    g.globalAlpha = 1
    g.fillStyle = h.fg
    g.textAlign = 'left'
    g.textBaseline = 'middle'
    let size = 40
    g.font = SANS(700, size)
    while (g.measureText(h.head).width > s.w * 0.68 && size > 14) {
      size -= 2
      g.font = SANS(700, size)
    }
    g.fillText(h.head, s.x + 18, s.y + s.h * 0.4)
    g.font = SANS(600, 16)
    let sub = 16
    while (g.measureText(h.sub).width > s.w * 0.7 && sub > 10) {
      sub -= 1
      g.font = SANS(600, sub)
    }
    g.fillText(h.sub, s.x + 19, s.y + s.h * 0.68)
    g.fillStyle = h.accent
    g.fillRect(s.x + 19, s.y + s.h * 0.82, 80, 6)
    grime(g, s, seed, 0.5)
  }
}

function plainBoard(text: string, bg: string, fg: string, serif = false): Painter {
  return (g, s) => {
    g.fillStyle = bg
    g.fillRect(s.x, s.y, s.w, s.h)
    g.strokeStyle = 'rgba(0,0,0,0.3)'
    g.lineWidth = 3
    g.strokeRect(s.x + 2, s.y + 2, s.w - 4, s.h - 4)
    g.fillStyle = fg
    fitText(g, text, s.x + s.w / 2, s.y + s.h / 2 + 2, s.w - 20, Math.min(34, s.h * 0.55), serif ? SERIF : SANS, serif ? 900 : 700, 1)
  }
}

// register every board (order matters only for packing)
SHOP_NAMES.forEach(([n, sub], i) => add(`shop:${i}`, 338, 72, shopSign(n, sub, i, hashStr(n))))
OFFICE_NAMES.forEach((n, i) => add(`office:${i}`, 338, 72, officeSign(n, hashStr(n))))
TOWER_NAMES.forEach((n, i) => add(`tower:${i}`, 338, 72, officeSign(n, hashStr(n) + 7)))
APT_NAMES.forEach((n, i) => add(`apt:${i}`, 338, 60, aptBoard(n)))
GODOWN_NAMES.forEach(([n, sub], i) => add(`godown:${i}`, 338, 72, godownBoard(n, sub, hashStr(n))))
for (const r of ROADS) add(`road:${r.id}`, 338, 72, roadBoard(r.name))
for (const [k, n] of [
  ['metro-lake', 'Ulsoor Lake'],
  ['metro-tech', 'Tech Park'],
  ['metro-mg', 'MG Road'],
  ['metro-stadium', 'Stadium'],
] as const)
  add(`metro:${k}`, 338, 72, metroBoard(n))
HOARDINGS.forEach((h, i) => add(h.key, 338, 128, hoarding(h, 900 + i)))
for (const [k, t, bg, fg, serif] of [
  ['busstop', 'BUS STOP', '#1f5c3a', '#ffffff', false],
  ['autostand', 'AUTO STAND', '#f2c230', '#1a1a1a', false],
  ['nopark', 'NO PARKING', '#ffffff', '#c8102e', false],
  ['police', 'POLICE', '#1d3f8a', '#ffffff', false],
  ['hospital', 'HOSPITAL', '#ffffff', '#c8102e', false],
  ['school', 'SCHOOL ZONE · GO SLOW', '#ffd23f', '#16325c', false],
  ['gokey', 'GOKEY RENTALS', '#ff8a2b', '#1a1a1a', false],
  ['trucks', 'HIGHWAY TRUCK RENTALS', '#1d3f8a', '#ffd166', false],
  ['fuel', 'INDUS FUEL', '#0f6e74', '#ffffff', false],
  ['temple', 'SRI GANAPATHI TEMPLE', '#c8401c', '#ffe9a8', true],
  ['nandi', 'NANDI TEMPLE', '#a33a17', '#ffe9a8', true],
  ['masjid', 'NOOR MASJID', '#1f6b4a', '#f2f2e6', true],
  ['church', 'CHURCH OF GOOD HOPE', '#f2ede0', '#3a2a5c', true],
  ['stadium', 'CITY CRICKET STADIUM', '#1f5c3a', '#ffffff', false],
  ['techpark', 'ORBIT TECH PARK', '#16253d', '#8fd3ff', false],
  ['depot', 'METRO DEPOT · NO ENTRY', '#5b2c8a', '#ffffff', false],
  ['busdepot', 'CITY BUS DEPOT', '#1f5c3a', '#ffe28a', false],
  ['lalbagh', 'LALBAGH BOTANICAL GARDEN', '#2d5a27', '#f6f1df', true],
  ['vidya', 'VIDYA INSTITUTE OF TECHNOLOGY', '#7a1f1f', '#f6e7c8', true],
  ['cubbon', 'CUBBON PARK', '#2d5a27', '#f6f1df', true],
  ['ulsoor', 'ULSOOR LAKE', '#0f5c74', '#f6f1df', true],
  ['foodcourt', 'FOOD COURT', '#ff6b4a', '#ffffff', false],
  ['gate', 'GATE 2 · VISITORS', '#16253d', '#ffffff', false],
  ['tickets', 'TICKETS', '#c8102e', '#ffffff', false],
  ['parking', 'P · PARKING', '#1f4f8a', '#ffffff', false],
  ['atm', 'ATM · 24 HRS', '#1f5fa8', '#ffffff', false],
  ['open', 'OPEN', '#c8102e', '#ffffff', false],
  ['chai', 'CHAI · COFFEE · BUN', '#fff1c9', '#8c2f2a', true],
  ['fruits', 'FRESH FRUITS', '#2f8a3a', '#ffffff', false],
  ['flowers', 'FLOWERS', '#d6336c', '#ffffff', false],
  ['welcome', 'WELCOME', '#1f6b3c', '#f4f6f2', false],
  ['platform', 'PLATFORM 1 · TOWARDS WHITEFIELD', '#5b2c8a', '#ffffff', false],
] as const)
  add(`b:${k}`, 338, 60, plainBoard(t, bg, fg, serif))

let TEX: THREE.CanvasTexture | null = null
let CANVAS: HTMLCanvasElement | null = null

function paintAll() {
  const g = CANVAS!.getContext('2d')!
  g.fillStyle = '#808080'
  g.fillRect(0, 0, W, H)
  for (const [key, p] of PAINTERS) {
    const s = SLOTS.get(key)!
    g.save()
    g.beginPath()
    g.rect(s.x, s.y, s.w, s.h)
    g.clip()
    p(g, s)
    g.restore()
  }
}

/** The sign atlas texture (painted on first use, repainted once web fonts are ready). */
export function signAtlas(): THREE.CanvasTexture {
  if (TEX) return TEX
  CANVAS = document.createElement('canvas')
  CANVAS.width = W
  CANVAS.height = H
  paintAll()
  const t = new THREE.CanvasTexture(CANVAS)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  t.generateMipmaps = true
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.magFilter = THREE.LinearFilter
  TEX = t
  try {
    const fonts = document.fonts
    Promise.all([fonts.load(SANS(700, 40)), fonts.load(SANS(600, 20)), fonts.load(SERIF(900, 40)), fonts.load(SERIF(700, 40))])
      .then(() => {
        paintAll()
        t.needsUpdate = true
      })
      .catch(() => {})
  } catch {
    /* no font loading API */
  }
  return t
}

/** UV rect [u0, v0, u1, v1] of a board (texture space; the canvas is flipped on upload). */
export function signUV(key: string): UVRect {
  const s = SLOTS.get(key)
  if (!s) throw new Error(`no sign ${key}`)
  return [s.x / W, 1 - (s.y + s.h) / H, (s.x + s.w) / W, 1 - s.y / H]
}

/** Aspect (width / height) of a board. */
export function signAspect(key: string) {
  const s = SLOTS.get(key)!
  return s.w / s.h
}

export const SHOP_COUNT = SHOP_NAMES.length
