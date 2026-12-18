/** Instantiates a founder template into a THREE joint hierarchy with meshes, materials and props. */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { OriginId } from '../../game/types'
import type { Tier } from '../../game/life'
import { EYE_S, EYE_X, eyeCenterZ, getTemplate, HEAD_K, NJ, OFFSET, PARENT, type MatDef } from './body'
import { merge, xf } from './geometry'
import { denimTex, fleeceTex, hairTex, laptopScreenTex, phoneScreenTex, puffTex, ribTex, skinTex, weaveTex } from './textures'

const shared = new Map<string, THREE.Material>()

function texFor(kind: MatDef['tex']) {
  switch (kind) {
    case 'fleece':
      return fleeceTex()
    case 'weave':
      return weaveTex()
    case 'denim':
      return denimTex()
    case 'rib':
      return ribTex()
    case 'skin':
      return skinTex()
    case 'hair':
      return hairTex()
    default:
      return null
  }
}

function emissiveTex(kind: MatDef['emissiveMap']) {
  if (kind === 'phone0') return phoneScreenTex(true)
  if (kind === 'phone') return phoneScreenTex(false)
  if (kind === 'laptop') return laptopScreenTex()
  return null
}

function createMaterial(d: MatDef): THREE.Material {
  const map = texFor(d.tex)
  const common = {
    color: new THREE.Color(d.color),
    roughness: d.rough,
    metalness: d.metal ?? 0,
    map,
    bumpMap: d.bump ? map : null,
    bumpScale: d.bump ?? 1,
    transparent: !!d.transparent,
    opacity: d.opacity ?? 1,
    depthWrite: !d.transparent,
    side: d.side === 'double' ? THREE.DoubleSide : THREE.FrontSide,
  }
  if (d.inst === 'skin' || d.inst === 'face') {
    return new THREE.MeshPhysicalMaterial({ ...common, sheen: 0.35, sheenRoughness: 0.6, sheenColor: new THREE.Color('#ffc8a8') })
  }
  const m = new THREE.MeshStandardMaterial(common)
  if (d.emissive) {
    m.emissive.set(d.emissive)
    m.emissiveMap = emissiveTex(d.emissiveMap)
    m.emissiveIntensity = d.emissiveMap ? 1.4 : 0.6
    if (m.emissiveMap) m.color.set('#000000')
  }
  if (d.transparent) m.polygonOffset = true
  if (d.transparent) {
    m.polygonOffsetFactor = -1
    m.polygonOffsetUnits = -1
  }
  return m
}

function sharedMaterial(d: MatDef) {
  const key = JSON.stringify(d)
  let m = shared.get(key)
  if (!m) {
    m = createMaterial(d)
    shared.set(key, m)
  }
  return m
}

/* ------------------------------------------------------------------ merged geometry cache */

interface Batch {
  joint: number
  geom: THREE.BufferGeometry
  mat: string
  shadow: boolean
  tag?: string
}
const batches = new Map<string, Batch[]>()

function getBatches(origin: OriginId, tier: Tier): Batch[] {
  const key = `${origin}-${tier}`
  const hit = batches.get(key)
  if (hit) return hit
  const t = getTemplate(origin, tier)
  const groups = new Map<string, Batch & { list: THREE.BufferGeometry[] }>()
  const out: Batch[] = []
  for (const p of t.parts) {
    // dynamic parts stay separate
    if (p.tag && p.tag !== 'fp') {
      out.push({ joint: p.joint, geom: p.geom, mat: p.mat, shadow: !!p.shadow, tag: p.tag })
      continue
    }
    const k = `${p.joint}|${p.mat}|${p.shadow ? 1 : 0}|${p.tag ?? ''}`
    let g = groups.get(k)
    if (!g) {
      g = { joint: p.joint, geom: null!, mat: p.mat, shadow: !!p.shadow, tag: p.tag, list: [] }
      groups.set(k, g)
    }
    g.list.push(p.geom)
  }
  for (const g of groups.values()) out.push({ joint: g.joint, geom: merge(g.list), mat: g.mat, shadow: g.shadow, tag: g.tag })
  batches.set(key, out)
  return out
}

/* ------------------------------------------------------------------ props */

const PHONES: { w: number; h: number; d: number; body: string; bezel: number; metal: number }[] = [
  { w: 0.074, h: 0.148, d: 0.013, body: '#4a4d52', bezel: 0.008, metal: 0 },
  { w: 0.074, h: 0.155, d: 0.0105, body: '#1d1e22', bezel: 0.005, metal: 0.1 },
  { w: 0.076, h: 0.16, d: 0.0095, body: '#2d4a73', bezel: 0.0035, metal: 0.2 },
  { w: 0.078, h: 0.165, d: 0.0088, body: '#3a3c40', bezel: 0.0025, metal: 0.6 },
  { w: 0.08, h: 0.168, d: 0.0082, body: '#b9a98c', bezel: 0.0015, metal: 0.85 },
]
const propGeo = new Map<string, THREE.BufferGeometry>()
function pg(key: string, make: () => THREE.BufferGeometry) {
  let g = propGeo.get(key)
  if (!g) {
    g = make()
    propGeo.set(key, g)
  }
  return g
}

/** Phone in "phone space": screen faces +z, long axis +y, centred. */
function makePhone(tier: Tier) {
  const s = PHONES[tier]
  const grp = new THREE.Group()
  const body = new THREE.Mesh(
    pg(`phone-body-${tier}`, () => new RoundedBoxGeometry(s.w, s.h, s.d, 2, tier >= 3 ? 0.004 : 0.006)),
    sharedMaterial({ color: s.body, rough: tier === 0 ? 0.7 : 0.3, metal: s.metal }),
  )
  const scr = new THREE.Mesh(
    pg(`phone-scr-${tier}`, () => new THREE.PlaneGeometry(s.w - s.bezel * 2, s.h - s.bezel * 2 - (tier === 0 ? 0.012 : 0))),
    sharedMaterial({ color: '#000000', rough: 0.15, emissive: '#ffffff', emissiveMap: tier === 0 ? 'phone0' : 'phone' }),
  )
  scr.position.z = s.d / 2 + 0.0006
  grp.add(body, scr)
  if (tier >= 2) {
    const cam = new THREE.Mesh(
      pg(`phone-cam-${tier}`, () => new RoundedBoxGeometry(tier === 4 ? 0.034 : 0.026, tier === 4 ? 0.034 : 0.03, 0.004, 2, 0.006)),
      sharedMaterial({ color: '#141518', rough: 0.2, metal: 0.4 }),
    )
    cam.position.set(-s.w / 2 + 0.022, s.h / 2 - 0.024, -s.d / 2 - 0.0015)
    grp.add(cam)
  }
  return { grp, screen: scr }
}

function makeCigarette() {
  const grp = new THREE.Group()
  // along +z, filter at z = 0
  const paper = new THREE.Mesh(
    pg('cig-paper', () => xf(new THREE.CylinderGeometry(0.0042, 0.0042, 0.062, 8), 0, 0, 0.026 + 0.031, Math.PI / 2)),
    sharedMaterial({ color: '#f1eee6', rough: 0.8 }),
  )
  const filter = new THREE.Mesh(
    pg('cig-filter', () => xf(new THREE.CylinderGeometry(0.0043, 0.0043, 0.026, 8), 0, 0, 0.013, Math.PI / 2)),
    sharedMaterial({ color: '#c98a4b', rough: 0.8 }),
  )
  const tipMat = new THREE.MeshStandardMaterial({ color: '#3a2a22', emissive: new THREE.Color('#ff5a1a'), emissiveIntensity: 1, roughness: 0.9 })
  const tip = new THREE.Mesh(
    pg('cig-tip', () => xf(new THREE.CylinderGeometry(0.0044, 0.004, 0.006, 8), 0, 0, 0.091, Math.PI / 2)),
    tipMat,
  )
  grp.add(paper, filter, tip)
  return { grp, tipMat, tipPos: new THREE.Vector3(0, 0, 0.094) }
}

function makeLadle() {
  const grp = new THREE.Group()
  const steel = sharedMaterial({ color: '#b8bcc2', rough: 0.3, metal: 1 })
  // handle runs down -y from the fist
  const h = new THREE.Mesh(
    pg('ladle-h', () => xf(new THREE.CylinderGeometry(0.0055, 0.0065, 0.34, 6), 0, -0.12, 0)),
    steel,
  )
  const bowl = new THREE.Mesh(
    pg('ladle-b', () => xf(new THREE.SphereGeometry(0.04, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), 0, -0.29, 0.0)),
    steel,
  )
  ;(bowl.material as THREE.Material).side = THREE.DoubleSide
  grp.add(h, bowl)
  return grp
}

/** Laptop in model space for the seated pose: base on the thighs, screen facing the founder (-z). */
function makeLaptop() {
  const grp = new THREE.Group()
  const alu = sharedMaterial({ color: '#9da2aa', rough: 0.35, metal: 0.8 })
  const base = new THREE.Mesh(pg('lap-base', () => new RoundedBoxGeometry(0.36, 0.016, 0.25, 2, 0.006)), alu)
  const keys = new THREE.Mesh(
    pg('lap-keys', () => xf(new THREE.PlaneGeometry(0.3, 0.12), 0, 0.0085, 0.02, -Math.PI / 2)),
    sharedMaterial({ color: '#202226', rough: 0.6 }),
  )
  const hinge = new THREE.Group()
  hinge.position.set(0, 0.008, 0.125)
  hinge.rotation.x = 0.28
  const lid = new THREE.Mesh(pg('lap-lid', () => xf(new RoundedBoxGeometry(0.36, 0.24, 0.008, 2, 0.004), 0, 0.12, 0)), alu)
  const scr = new THREE.Mesh(
    pg('lap-scr', () => xf(new THREE.PlaneGeometry(0.33, 0.21), 0, 0.123, -0.0045, 0, Math.PI, 0)),
    sharedMaterial({ color: '#000000', rough: 0.2, emissive: '#ffffff', emissiveMap: 'laptop' }),
  )
  hinge.add(lid, scr)
  grp.add(base, keys, hinge)
  base.castShadow = true
  return grp
}

/* ------------------------------------------------------------------ rig */

export interface Rig {
  model: THREE.Group
  joints: THREE.Group[]
  hair: THREE.Mesh | null
  lids: THREE.Mesh[]
  fpHide: THREE.Object3D[]
  mats: {
    skin: THREE.MeshPhysicalMaterial
    face: THREE.MeshPhysicalMaterial
    stubble: THREE.MeshStandardMaterial
    bags: THREE.MeshStandardMaterial
    tip: THREE.MeshStandardMaterial
  }
  props: {
    phone: THREE.Group
    phoneScreen: THREE.Mesh
    cig: THREE.Group
    cigTip: THREE.Vector3
    ladle: THREE.Group
    laptop: THREE.Group
  }
  messBase: number
  stubbleBase: number
  dispose(): void
}

export function buildRig(origin: OriginId, tier: Tier): Rig {
  const t = getTemplate(origin, tier)
  const model = new THREE.Group()
  model.name = 'founder'
  const joints: THREE.Group[] = []
  for (let i = 0; i < NJ; i++) {
    const g = new THREE.Group()
    g.position.set(...OFFSET[i])
    joints.push(g)
    if (PARENT[i] < 0) model.add(g)
    else joints[PARENT[i]].add(g)
  }
  const inst = {
    skin: createMaterial(t.mats.skin) as THREE.MeshPhysicalMaterial,
    face: createMaterial(t.mats.face) as THREE.MeshPhysicalMaterial,
    stubble: createMaterial(t.mats.stubble) as THREE.MeshStandardMaterial,
    bags: createMaterial(t.mats.bags) as THREE.MeshStandardMaterial,
  }
  const matFor = (key: string): THREE.Material => {
    const d = t.mats[key]
    if (!d) throw new Error(`founder: missing material ${key}`)
    if (d.inst === 'skin') return inst.skin
    if (d.inst === 'face') return inst.face
    if (d.inst === 'stubble') return inst.stubble
    if (d.inst === 'bags') return inst.bags
    return sharedMaterial(d)
  }
  let hair: THREE.Mesh | null = null
  const lids: THREE.Mesh[] = []
  const fpHide: THREE.Object3D[] = [joints[3]]
  for (const b of getBatches(origin, tier)) {
    const m = new THREE.Mesh(b.geom, matFor(b.mat))
    m.castShadow = b.shadow
    m.receiveShadow = b.shadow
    joints[b.joint].add(m)
    if (b.tag === 'fp') fpHide.push(m)
    if (b.tag === 'hair') {
      hair = m
      m.morphTargetInfluences = [0]
    }
    if (b.tag === 'lidL' || b.tag === 'lidR') {
      const sx = b.tag === 'lidL' ? 1 : -1
      m.position.set(sx * EYE_X, EYE_S, eyeCenterZ())
      // lash line along the lid rim
      const lash = new THREE.Mesh(
        pg('lash', () => xf(new THREE.TorusGeometry(0.0147, 0.0017, 4, 12, Math.PI), 0, 0.0058, 0, Math.PI / 2, 0, 0)),
        sharedMaterial({ color: '#0d0a09', rough: 0.7 }),
      )
      m.add(lash)
      lids.push(m)
    }
    if (b.tag === 'stubble' || b.tag === 'bags') m.renderOrder = 1
  }

  joints[4].scale.setScalar(HEAD_K)

  const phone = makePhone(tier)
  // in the right hand: palm faces +x (medial) for the right hand at rest
  const phoneHolder = new THREE.Group()
  phoneHolder.position.set(0.024, -0.085, 0.012)
  phoneHolder.rotation.set(0, Math.PI / 2, 0)
  phoneHolder.add(phone.grp)
  joints[12].add(phoneHolder)

  const cig = makeCigarette()
  const cigHolder = new THREE.Group()
  cigHolder.position.set(0.012, -0.1, 0.022)
  cigHolder.rotation.set(0, 0.2, 0)
  cigHolder.add(cig.grp)
  joints[12].add(cigHolder)

  const ladle = makeLadle()
  ladle.position.set(0.012, -0.06, 0.01)
  joints[12].add(ladle)

  const laptop = makeLaptop()
  laptop.position.set(0, 0.72, 0.3)
  laptop.rotation.x = -0.12
  model.add(laptop)

  phoneHolder.visible = cigHolder.visible = ladle.visible = laptop.visible = false

  return {
    model,
    joints,
    hair,
    lids,
    fpHide,
    mats: { ...inst, tip: cig.tipMat },
    props: { phone: phoneHolder, phoneScreen: phone.screen, cig: cigHolder, cigTip: cig.tipPos, ladle, laptop },
    messBase: t.messBase,
    stubbleBase: t.stubbleBase,
    dispose() {
      inst.skin.dispose()
      inst.face.dispose()
      inst.stubble.dispose()
      inst.bags.dispose()
      cig.tipMat.dispose()
    },
  }
}

/** Soft smoke sprite pool (only shown in the smoke pose). */
export function makeSmokePool(n = 8) {
  const grp = new THREE.Group()
  const sprites: THREE.Sprite[] = []
  for (let i = 0; i < n; i++) {
    const m = new THREE.SpriteMaterial({ map: puffTex(), color: '#d9dadc', transparent: true, opacity: 0, depthWrite: false })
    const s = new THREE.Sprite(m)
    s.visible = false
    s.userData = { t: 0, life: 1, vx: 0, vz: 0 }
    sprites.push(s)
    grp.add(s)
  }
  return {
    grp,
    sprites,
    dispose() {
      for (const s of sprites) s.material.dispose()
    },
  }
}
