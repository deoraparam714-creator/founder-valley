/**
 * Material palette for the home interiors, per home kind. Factories are lazy: a room only pays for
 * the textures it actually uses. Textures are cached module-wide; materials are created per mount.
 */
import * as THREE from 'three'
import type { HomeKind } from '../../game/life'
import { cityNightTexture, fabricTexture, plasterTexture, screenTexture, stoneTexture, tileTexture, woodTexture } from './textures'

type Factory = () => THREE.Material

function tex(t: THREE.Texture, size: number) {
  t.repeat.set(1 / size, 1 / size)
  return t
}

const std = (color: string, roughness = 0.7, metalness = 0, extra: THREE.MeshStandardMaterialParameters = {}): Factory => () =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })

const mapped = (t: () => THREE.Texture, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}, bump = 0): Factory => () => {
  const map = t()
  return new THREE.MeshStandardMaterial({ map, roughness, ...(bump ? { bumpMap: map, bumpScale: bump } : {}), ...extra })
}

const basic = (color: string, extra: THREE.MeshBasicMaterialParameters = {}): Factory => () =>
  new THREE.MeshBasicMaterial({ color, toneMapped: false, ...extra })

/** Shared across all homes. */
const COMMON: Record<string, Factory> = {
  steel: std('#8d949b', 0.38, 0.75),
  steelDark: std('#3b4046', 0.5, 0.6),
  chrome: std('#dfe4e8', 0.18, 1),
  black: std('#17171a', 0.45),
  blackMatte: std('#1e1e22', 0.85),
  white: std('#e9e6df', 0.55),
  offWhite: std('#d8d2c4', 0.7),
  glass: () => new THREE.MeshStandardMaterial({ color: '#9fb9cc', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.14, depthWrite: false }),
  screen: () => new THREE.MeshBasicMaterial({ map: screenTexture('code', { bg: '#0f1a2e', fg: '#7fb8ff' }), toneMapped: false }),
  tvScreen: () => new THREE.MeshBasicMaterial({ map: screenTexture('tv', { bg: '#1a1530', fg: '#ff9f7a' }), color: '#9a8a9a', toneMapped: false }),
  emitWarm: basic('#ffd9a0'),
  emitShade: basic('#f4c27e'),
  emitCool: basic('#eef8ff'),
  emitBulb: basic('#ffc86b'),
  emitPool: basic('#3fb9c9'),
  plant: std('#3d6b33', 0.85),
  plantDark: std('#2a4f27', 0.9),
  pot: std('#a65a3b', 0.9),
  potGrey: std('#6d6a66', 0.8),
  soil: std('#3a2a1e', 1),
  paper: std('#eee7d8', 0.9),
  book1: std('#8a2f2f', 0.8),
  book2: std('#2f4f6f', 0.8),
  book3: std('#c9a24a', 0.8),
  cloth1: mapped(() => tex(fabricTexture('c1', { base: '#b0453f', stripes: '#e8d6c0', n: 6 }), 0.6)),
  cloth2: mapped(() => tex(fabricTexture('c2', { base: '#2f5d8a' }), 0.6)),
  cloth3: std('#d9b950', 0.95),
  towel: std('#d27a40', 1),
  rope: std('#2b6fd1', 0.6),
  wire: std('#0e0e10', 0.6),
  red: std('#b3261c', 0.45, 0.2),
  bag: std('#2a3442', 0.9),
  bucket: std('#2f7bd3', 0.5),
  plasticRed: std('#a8282a', 0.45),
  plasticWhite: std('#e8e4dc', 0.4),
  rubber: std('#20201f', 0.95),
  mat: std('#5a6f4f', 0.95),
  matPurple: std('#5b4a7a', 0.95),
  cityGlow: () => new THREE.MeshBasicMaterial({ map: cityNightTexture('main'), toneMapped: false, fog: false }),
  cityGlowFar: () => new THREE.MeshBasicMaterial({ map: cityNightTexture('far', { seed: 7, towers: 1.4 }), toneMapped: false, fog: false }),
  steelGrille: std('#4a5560', 0.6, 0.5),
  frameGreen: std('#3e6e5a', 0.6, 0.2),
  doorPaint: std('#7a4b2a', 0.6),
  tubeHolder: std('#f2f2ee', 0.5),
  granite: mapped(() => tex(tileTexture('granite', { base: '#2b2b2f', grout: '#2b2b2f', n: 1, vary: 0, speckle: true, chips: ['#55555a', '#77736a', '#121214'] }), 1.4), 0.3),
  vessel: std('#c3c7cc', 0.25, 0.9),
  stove: std('#2a2a2c', 0.4, 0.5),
  flame: basic('#5aa0ff'),
  cylinder: std('#c22a1e', 0.4, 0.2),
  ceilingFan: std('#e4e0d8', 0.5, 0.1),
  ash: std('#7d7a75', 0.9),
  poche: basic('#06070b', { fog: false }),
}

const PER: Record<HomeKind, Record<string, Factory>> = {
  pg: {
    floor: mapped(() => tex(tileTexture('pg-floor', { base: '#7d4a3a', grout: '#4e3026', n: 4, vary: 0.12, chips: ['#8c5f4e', '#5d3226', '#9a7a68'] }), 2.4), 0.55, {}, 0.02),
    wall: mapped(() => tex(plasterTexture('pg-wall', { base: '#9cc1ad', stains: 2, peel: '#dfe3d2', amt: 0.09 }), 3.2), 0.95, {}, 0.015),
    wallOut: mapped(() => tex(plasterTexture('pg-out', { base: '#b9ab8f', stains: 3, amt: 0.1 }), 3.2), 0.95),
    ceiling: mapped(() => tex(plasterTexture('pg-ceil', { base: '#d9d6cb', stains: 1, amt: 0.05 }), 4), 0.95),
    skirt: std('#5a2a20', 0.6),
    wood: mapped(() => tex(woodTexture('pg-wood', { base: '#7a5234', dark: '40,22,10' }), 1.2), 0.75),
    almirah: std('#6f7d79', 0.42, 0.55),
    mattress: std('#cdbfa4', 0.95),
    sheetA: mapped(() => tex(fabricTexture('pg-sheetA', { base: '#3f5f9a', check: '#c9d4ea', n: 8 }), 0.9), 0.95),
    sheetB: mapped(() => tex(fabricTexture('pg-sheetB', { base: '#8c3a4a', check: '#e6b9a6', n: 8 }), 0.9), 0.95),
    pillow: std('#e6dccb', 0.95),
    blanket: mapped(() => tex(fabricTexture('pg-blanket', { base: '#5a4a6e', check: '#7a6a8e', n: 4 }), 0.7), 1),
    parapet: mapped(() => tex(plasterTexture('pg-parapet', { base: '#b8ae98', stains: 4, amt: 0.12 }), 2.5), 0.95),
    balconyFloor: mapped(() => tex(tileTexture('pg-bal', { base: '#7a7468', grout: '#4b463e', n: 3, vary: 0.15, speckle: true }), 2), 0.8),
    laptop: std('#2f3134', 0.5, 0.4),
  },
  flat: {
    floor: mapped(() => tex(tileTexture('flat-floor', { base: '#d8c9ad', grout: '#a79677', n: 4, vary: 0.05, speckle: true }), 3.2), 0.35, {}, 0.01),
    wall: mapped(() => tex(plasterTexture('flat-wall', { base: '#e6dccb', amt: 0.035 }), 3.5), 0.92),
    wallAccent: mapped(() => tex(plasterTexture('flat-accent', { base: '#b5694b', amt: 0.04 }), 3.5), 0.92),
    wallOut: mapped(() => tex(plasterTexture('flat-out', { base: '#cbbfa8', amt: 0.06, stains: 1 }), 3.5), 0.95),
    ceiling: std('#ece6da', 0.95),
    skirt: std('#8a7a62', 0.6),
    wood: mapped(() => tex(woodTexture('flat-wood', { base: '#8a5a36', dark: '45,25,10' }), 1.2), 0.6),
    woodDark: mapped(() => tex(woodTexture('flat-wood-dark', { base: '#4a3020', dark: '20,10,5' }), 1.2), 0.55),
    sofa: mapped(() => tex(fabricTexture('flat-sofa', { base: '#56697a', n: 16 }), 0.5), 0.95),
    cushion: std('#d4a14a', 0.95),
    rug: mapped(() => tex(fabricTexture('flat-rug', { base: '#7a3b33', check: '#c79a5c', n: 10 }), 1.6), 1),
    mattress: std('#e8e2d6', 0.95),
    sheetB: mapped(() => tex(fabricTexture('flat-sheet', { base: '#e9e2d4', stripes: '#7d9ab8', n: 10 }), 1), 0.95),
    pillow: std('#f1ebe0', 0.95),
    blanket: std('#4f6d8a', 0.95),
    alu: std('#9aa0a5', 0.4, 0.7),
    cabinet: std('#e8e2d6', 0.5),
    parapet: mapped(() => tex(plasterTexture('flat-parapet', { base: '#cbbfa8', amt: 0.06 }), 3), 0.9),
    balconyFloor: mapped(() => tex(tileTexture('flat-bal', { base: '#9a8c78', grout: '#6b604f', n: 4, vary: 0.1 }), 2), 0.7),
    laptop: std('#a9adb2', 0.35, 0.6),
    officeChair: std('#232528', 0.7),
  },
  apartment: {
    floor: mapped(() => tex(tileTexture('apt-floor', { base: '#bdb8b0', grout: '#a39d93', n: 2, vary: 0.04, speckle: true }), 3.6), 0.22, {}, 0.005),
    wall: mapped(() => tex(plasterTexture('apt-wall', { base: '#e9e6e0', amt: 0.025 }), 4), 0.9),
    wallAccent: mapped(() => tex(woodTexture('apt-panel', { base: '#6e4a30', dark: '30,18,8', planks: 6, vertical: true }), 2.4), 0.6),
    wallOut: std('#2b2e35', 0.8),
    ceiling: std('#f0eee9', 0.95),
    skirt: std('#c9c4bb', 0.5),
    wood: mapped(() => tex(woodTexture('apt-wood', { base: '#9a6c45', dark: '50,28,12' }), 1.4), 0.5),
    woodDark: mapped(() => tex(woodTexture('apt-wood-dark', { base: '#3d281b', dark: '15,8,4' }), 1.2), 0.45),
    sofa: mapped(() => tex(fabricTexture('apt-sofa', { base: '#b9ab96', n: 20 }), 0.5), 0.95),
    cushion: std('#2f4a5e', 0.95),
    rug: mapped(() => tex(fabricTexture('apt-rug', { base: '#d8cfc0', stripes: '#8a7d6a', n: 14 }), 2), 1),
    mattress: std('#ece7dd', 0.95),
    sheetB: std('#cfd6dc', 0.95),
    pillow: std('#f4f0e8', 0.95),
    blanket: std('#2f3e4f', 0.95),
    alu: std('#2c2f33', 0.45, 0.6),
    cabinet: std('#3a3f45', 0.45, 0.1),
    counter: mapped(() => tex(tileTexture('apt-quartz', { base: '#e6e2da', grout: '#e6e2da', n: 1, vary: 0, speckle: true, chips: ['#c9c3b8', '#f5f2ec'] }), 1.6), 0.25),
    parapet: std('#3a3d44', 0.6, 0.3),
    balconyFloor: mapped(() => tex(woodTexture('apt-deck', { base: '#6a4a33', dark: '30,18,8', planks: 8 }), 2.2), 0.8),
    laptop: std('#b8bcc0', 0.3, 0.7),
    officeChair: std('#1c1d20', 0.6),
  },
  villa: {
    floor: mapped(() => tex(woodTexture('villa-floor', { base: '#9b6e47', dark: '50,28,12', planks: 7 }), 3), 0.45, {}, 0.01),
    wall: mapped(() => tex(plasterTexture('villa-wall', { base: '#ebe3d6', amt: 0.03 }), 4), 0.9),
    wallAccent: mapped(() => tex(stoneTexture('villa-stone', { base: '#9a8a74', joint: '#4a4036' }), 3.4), 0.95, {}, 0.04),
    wallOut: std('#3a3530', 0.8),
    ceiling: mapped(() => tex(woodTexture('villa-ceil', { base: '#7a5236', dark: '35,20,8', planks: 10 }), 3), 0.7),
    skirt: std('#5a4030', 0.6),
    wood: mapped(() => tex(woodTexture('villa-wood', { base: '#8a5c3a', dark: '40,22,10' }), 1.4), 0.5),
    woodDark: mapped(() => tex(woodTexture('villa-wood-dark', { base: '#3a2516', dark: '15,8,4' }), 1.2), 0.45),
    sofa: mapped(() => tex(fabricTexture('villa-sofa', { base: '#e3d8c6', n: 20 }), 0.5), 0.95),
    cushion: std('#8a4f2e', 0.95),
    rug: mapped(() => tex(fabricTexture('villa-rug', { base: '#bfae94', check: '#8f7b5f', n: 12 }), 2.4), 1),
    mattress: std('#f0ebe2', 0.95),
    sheetB: std('#e9dfd0', 0.95),
    pillow: std('#f7f2ea', 0.95),
    blanket: std('#7a4a30', 0.95),
    alu: std('#2a2520', 0.5, 0.4),
    cabinet: std('#2e2a26', 0.45),
    counter: mapped(() => tex(tileTexture('villa-marble', { base: '#ece8e0', grout: '#ece8e0', n: 1, vary: 0, speckle: true, chips: ['#cfc8bb', '#b9b2a6'] }), 1.6), 0.2),
    parapet: std('#2c2a28', 0.5, 0.3),
    balconyFloor: mapped(() => tex(stoneTexture('villa-terrace', { base: '#8c8478', joint: '#5a544c' }), 4), 0.9),
    laptop: std('#b8bcc0', 0.3, 0.7),
    officeChair: std('#3a2a20', 0.6),
  },
}

export function makeMaterial(kind: HomeKind, key: string): THREE.Material {
  const f = PER[kind][key] ?? COMMON[key]
  if (!f) {
    console.warn('[HomeInterior] unknown material', key)
    return new THREE.MeshStandardMaterial({ color: '#ff00ff' })
  }
  return f()
}

/** Materials that should neither cast nor receive shadows (glass, emissive, backdrop). */
export const NO_SHADOW = new Set(['glass', 'screen', 'tvScreen', 'emitWarm', 'emitShade', 'emitCool', 'emitBulb', 'emitPool', 'cityGlow', 'cityGlowFar', 'flame', 'poche'])
/** Big surfaces that receive but don't need to cast (saves shadow-map fill). */
export const RECEIVE_ONLY = new Set(['floor', 'ceiling', 'balconyFloor', 'rug', 'mat', 'matPurple'])
