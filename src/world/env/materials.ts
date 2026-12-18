/**
 * Shared PBR materials for the street, created once (lazily, on first use) and reused by every mesh.
 * Most use vertexColors so merged geometry (see kit.ts) can tint one textured material many ways:
 * one plaster material paints every building in its own colour, in one draw call.
 */
import * as THREE from 'three'
import {
  barkTexture,
  brickTextures,
  concreteTextures,
  curtainWallTextures,
  metalTextures,
  plasterTextures,
  roofTileTextures,
  woodTextures,
} from '../textures'
import { nightBind } from './atmoState'

export type MatKey =
  | 'plaster'
  | 'concrete'
  | 'granite'
  | 'brick'
  | 'metalV'
  | 'metalH'
  | 'wood'
  | 'roofTile'
  | 'paint'
  | 'gloss'
  | 'steel'
  | 'rubber'
  | 'fabric'
  | 'glass'
  | 'glassLit'
  | 'shopGlow'
  | 'bulb'
  | 'curtain'
  | 'skin'
  | 'bark'
  | 'sign'
  | 'glassClear'

let MATS: Record<MatKey, THREE.Material> | null = null

/** Multiply the emissive term by the vertex colour (so one material can glow in many colours). */
function tintEmissive(m: THREE.MeshStandardMaterial) {
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif',
    )
  }
  m.customProgramCacheKey = () => 'tintEmissive'
  return m
}

function std(p: THREE.MeshStandardMaterialParameters) {
  return new THREE.MeshStandardMaterial({ vertexColors: true, ...p })
}

export function mats(): Record<MatKey, THREE.Material> {
  if (MATS) return MATS
  const metalV = metalTextures(true)
  const metalH = metalTextures(false)
  const cw = curtainWallTextures()
  // lit windows: emissive is multiplied by the vertex colour, so each window can glow warm or cool
  const glassLit = tintEmissive(
    new THREE.MeshStandardMaterial({ color: '#2a333a', metalness: 0.9, roughness: 0.08, emissive: '#ffffff', vertexColors: true }),
  )
  nightBind(glassLit, 'emissiveIntensity', 0, 1.6, 0.7)
  // sign lightboxes: base colour = vertex colour; at night the face glows in its own colour
  const sign = tintEmissive(new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: '#ffffff', vertexColors: true }))
  nightBind(sign, 'emissiveIntensity', 0.12, 1.5, 0.7)
  const shopGlow = new THREE.MeshStandardMaterial({ color: '#d9c4a5', roughness: 0.6, emissive: '#ffbd7a' })
  nightBind(shopGlow, 'emissiveIntensity', 0.25, 1.4, 0.7)
  const bulb = new THREE.MeshStandardMaterial({ color: '#f4f1e8', roughness: 0.3, emissive: '#ffd9a0' })
  nightBind(bulb, 'emissiveIntensity', 0, 7, 0.6)
  const curtain = new THREE.MeshStandardMaterial({
    map: cw.map,
    roughnessMap: cw.orm,
    metalnessMap: cw.orm,
    roughness: 1,
    metalness: 1,
    emissive: '#ffffff',
    emissiveMap: cw.emissive,
    envMapIntensity: 1.2,
  })
  nightBind(curtain, 'emissiveIntensity', 0, 1.3, 0.7)
  MATS = {
    plaster: std({ map: plasterTextures().map, roughness: 0.92 }),
    concrete: std({ map: concreteTextures().map, roughness: 0.9 }),
    granite: std({ map: concreteTextures().map, roughness: 0.32, metalness: 0.05 }),
    brick: std({ map: brickTextures().map, roughness: 0.88 }),
    metalV: std({ map: metalV.map, roughnessMap: metalV.orm, metalnessMap: metalV.orm, roughness: 1, metalness: 0.3 }),
    metalH: std({ map: metalH.map, roughnessMap: metalH.orm, metalnessMap: metalH.orm, roughness: 1, metalness: 0.3 }),
    wood: std({ map: woodTextures().map, roughness: 0.78 }),
    roofTile: std({ map: roofTileTextures().map, roughness: 0.8 }),
    paint: std({ roughness: 0.62 }),
    gloss: std({ roughness: 0.3, metalness: 0.15 }),
    steel: std({ roughness: 0.38, metalness: 0.85 }),
    rubber: std({ roughness: 0.95 }),
    fabric: std({ roughness: 1 }),
    glass: new THREE.MeshStandardMaterial({ color: '#1d272d', metalness: 0.9, roughness: 0.07 }),
    glassLit,
    shopGlow,
    bulb,
    curtain,
    skin: std({ roughness: 0.55 }),
    bark: std({ map: barkTexture(), roughness: 0.95 }),
    sign,
    glassClear: new THREE.MeshStandardMaterial({
      color: '#a9bcc4',
      metalness: 1,
      roughness: 0.04,
      transparent: true,
      opacity: 0.28,
      depthWrite: false,
    }),
  }
  return MATS
}
