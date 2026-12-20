/**
 * City materials (all MeshStandardMaterial underneath, so fog, shadows, the env map and point lights just work):
 *
 *   uberMaterial()    – everything built with Batch: a per-vertex material id picks the texture layer (or the sign
 *                       atlas), roughness, metalness and night glow. One draw call per chunk.
 *   facadeMaterial()  – building shells: procedural windows, shopfronts and roofs in world space, lit at night.
 *   roadMaterial()    – carriageways: asphalt plus lane paint, zebras and stop lines computed per pixel (no decals,
 *                       no z-fighting at any distance).
 *   groundMaterial()  – the ground between roads: dry grass / packed earth mixed by noise and district.
 *
 * Night: every glow reads skyUniforms.night, which Atmosphere blends with the time of day.
 */
import * as THREE from 'three'
import { skyUniforms } from '../env/atmoState'
import { asphaltTextures } from '../textures'
import { cityLayers, LAYER } from './layers'
import { signAtlas } from './signs'

// ------------------------------------------------------------------ material table (uber)

type Def = [name: string, layer: number, rough: number, metal: number, mode: number]

/**
 * Emissive modes: 0 none · 1 lightbox (glows at night) · 2 lit window (dark glass by day, tint glows at night) ·
 * 3 shop interior (always a little lit) · 4 lamp bulb · 5 always-on neon · 6 texture-lit panes (layer alpha) ·
 * 7 dim night glow · 8 two-tone stripes (layer alpha mixes canvas white and the tint).
 */
const DEFS: Def[] = [
  ['plaster', LAYER.plaster, 0.92, 0, 0],
  ['brick', LAYER.brick, 0.88, 0, 0],
  ['concrete', LAYER.concrete, 0.9, 0, 0],
  ['metalV', LAYER.metalV, 0.55, 0.35, 0],
  ['shutter', LAYER.shutter, 0.5, 0.4, 0],
  ['wood', LAYER.wood, 0.78, 0, 0],
  ['rooftile', LAYER.rooftile, 0.8, 0, 0],
  ['pavers', LAYER.pavers, 0.9, 0, 0],
  ['kerb', LAYER.kerb, 0.8, 0, 0],
  ['asphalt', LAYER.asphalt, 0.92, 0, 0],
  ['stone', LAYER.stone, 0.75, 0, 0],
  ['awning', LAYER.awning, 0.95, 0, 8],
  ['grass', LAYER.grass, 0.96, 0, 0],
  ['soil', LAYER.soil, 0.98, 0, 0],
  ['hedge', LAYER.hedge, 0.9, 0, 0],
  ['tiles', LAYER.tiles, 0.45, 0, 0],
  ['curtain', LAYER.curtain, 0.08, 0.75, 6],
  ['windows', LAYER.windows, 0.6, 0.05, 6],
  ['asbestos', LAYER.asbestos, 0.9, 0, 0],
  ['jali', LAYER.jali, 0.85, 0, 0],
  ['sculpt', LAYER.sculpt, 0.85, 0, 0],
  ['marble', LAYER.marble, 0.32, 0, 0],
  ['ballast', LAYER.ballast, 0.96, 0, 0],
  ['paint', -1, 0.62, 0, 0],
  ['gloss', -1, 0.3, 0.15, 0],
  ['steel', -1, 0.4, 0.85, 0],
  ['chrome', -1, 0.15, 1, 0],
  ['rubber', -1, 0.95, 0, 0],
  ['fabric', -1, 1, 0, 0],
  ['glass', -1, 0.06, 0.85, 0],
  ['glassLit', -1, 0.08, 0.5, 2],
  ['interior', -1, 0.7, 0, 3],
  ['sign', 100, 0.45, 0, 1],
  ['signFlat', 100, 0.62, 0, 0],
  ['lightbox', -1, 0.4, 0, 1],
  ['bulb', -1, 0.3, 0, 4],
  ['neon', -1, 0.4, 0, 5],
  ['dimGlow', -1, 0.5, 0, 7],
  ['water', -1, 0.06, 0.4, 0],
  ['leaf', LAYER.hedge, 0.85, 0, 0],
  ['plasterGlow', LAYER.plaster, 0.9, 0, 7],
]

export const MAT = Object.fromEntries(DEFS.map((d, i) => [d[0], i])) as Record<
  | 'plaster'
  | 'brick'
  | 'concrete'
  | 'metalV'
  | 'shutter'
  | 'wood'
  | 'rooftile'
  | 'pavers'
  | 'kerb'
  | 'asphalt'
  | 'stone'
  | 'awning'
  | 'grass'
  | 'soil'
  | 'hedge'
  | 'tiles'
  | 'curtain'
  | 'windows'
  | 'asbestos'
  | 'jali'
  | 'sculpt'
  | 'marble'
  | 'ballast'
  | 'paint'
  | 'gloss'
  | 'steel'
  | 'chrome'
  | 'rubber'
  | 'fabric'
  | 'glass'
  | 'glassLit'
  | 'interior'
  | 'sign'
  | 'signFlat'
  | 'lightbox'
  | 'bulb'
  | 'neon'
  | 'dimGlow'
  | 'water'
  | 'leaf'
  | 'plasterGlow',
  number
>

const SHARED_GLSL = /* glsl */ `
float cHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
float cNoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y);
}
// anti-aliased step: 0 below e, 1 above
float cStep(float e, float x) { float w = max(fwidth(x), 1e-5) * 0.7; return clamp((x - e) / w + 0.5, 0.0, 1.0); }
float cRect(vec2 p, vec2 lo, vec2 hi) { return cStep(lo.x, p.x) * (1.0 - cStep(hi.x, p.x)) * cStep(lo.y, p.y) * (1.0 - cStep(hi.y, p.y)); }
`

let UBER: THREE.MeshStandardMaterial | null = null

/** The shared uber material for every Batch-built mesh. */
export function uberMaterial(): THREE.MeshStandardMaterial {
  if (UBER) return UBER
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  const mats = DEFS.map((d) => new THREE.Vector4(d[1], d[2], d[3], d[4]))
  const uniforms = {
    uLayers: { value: cityLayers() },
    uSigns: { value: signAtlas() },
    uMats: { value: mats },
    uNight: skyUniforms.night,
  }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec2 aUv;
        attribute vec4 aCol;
        uniform vec4 uMats[${DEFS.length}];
        varying vec2 vCUv;
        varying vec3 vTint;
        flat varying vec4 vMat;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vCUv = aUv;
        vTint = pow(aCol.rgb, vec3(2.2));
        vMat = uMats[int(aCol.a * 255.0 + 0.5)];`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform highp sampler2DArray uLayers;
        uniform sampler2D uSigns;
        uniform float uNight;
        varying vec2 vCUv;
        varying vec3 vTint;
        flat varying vec4 vMat;`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 cdx = dFdx(vCUv);
        vec2 cdy = dFdy(vCUv);
        vec4 cTex = vec4(1.0);
        if (vMat.x > 99.5) cTex = textureGrad(uSigns, vCUv, cdx, cdy);
        else if (vMat.x > -0.5) cTex = textureGrad(uLayers, vec3(vCUv, vMat.x), cdx, cdy);
        int cMode = int(vMat.w + 0.5);
        vec3 cAlb = cTex.rgb * vTint;
        if (cMode == 8) cAlb = cTex.rgb * mix(vec3(0.93, 0.91, 0.86), vTint, cTex.a);
        if (cMode == 2) cAlb = vec3(0.035, 0.045, 0.055);
        diffuseColor.rgb *= cAlb;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vMat.y;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vMat.z;')
      .replace(
        '#include <emissivemap_fragment>',
        `{
          float cn = uNight;
          vec3 ce = vec3(0.0);
          if (cMode == 1) ce = cAlb * (0.05 + 1.35 * pow(cn, 0.7));
          else if (cMode == 2) ce = vTint * cn * 1.5;
          else if (cMode == 3) ce = cAlb * (0.22 + 1.1 * cn);
          else if (cMode == 4) ce = vTint * (5.5 * pow(cn, 0.6));
          else if (cMode == 5) ce = cAlb * 1.6;
          else if (cMode == 6) ce = vec3(1.0, 0.78, 0.5) * (1.0 - cTex.a) * cn * 1.4;
          else if (cMode == 7) ce = cAlb * 0.8 * cn;
          totalEmissiveRadiance += ce;
        }`,
      )
  }
  m.customProgramCacheKey = () => 'city-uber-v1'
  UBER = m
  return m
}

// ------------------------------------------------------------------ facades

/** Facade kinds (aF0.w). */
export const FK = { plain: 0, resi: 1, office: 2, curtain: 3, shed: 4, oldhouse: 5, apart: 6 } as const
/** Ground-floor styles (aF2.z). */
export const GS = { none: 0, shops: 1, lobby: 2, doors: 3, stilt: 4 } as const

let FACADE: THREE.MeshStandardMaterial | null = null

export function facadeMaterial(): THREE.MeshStandardMaterial {
  if (FACADE) return FACADE
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 })
  const uniforms = { uLayers: { value: cityLayers() }, uNight: skyUniforms.night }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aCol;
        attribute vec4 aF0;
        attribute vec4 aF1;
        attribute vec4 aF2;
        varying vec3 vFW;
        varying vec3 vFN;
        varying vec3 vFTint;
        flat varying vec4 vF0;
        flat varying vec4 vF1;
        flat varying vec4 vF2;
        flat varying float vFLayer;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vFW = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vFN = normalize(mat3(modelMatrix) * objectNormal);
        vFTint = pow(aCol.rgb, vec3(2.2));
        vFLayer = floor(aCol.a * 255.0 + 0.5);
        vF0 = aF0; vF1 = aF1; vF2 = aF2;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform highp sampler2DArray uLayers;
        uniform float uNight;
        varying vec3 vFW;
        varying vec3 vFN;
        varying vec3 vFTint;
        flat varying vec4 vF0;
        flat varying vec4 vF1;
        flat varying vec4 vF2;
        flat varying float vFLayer;
        ${SHARED_GLSL}`,
      )
      .replace(
        '#include <map_fragment>',
        `
        bool fRoof = vFN.y > 0.5;
        float fAlong = abs(vFN.z) > abs(vFN.x) ? vFW.x : vFW.z;
        float fTile = vFLayer == ${LAYER.brick}.0 ? 2.4 : 4.0;
        vec2 fUv = fRoof ? vFW.xz / 4.0 : vec2(fAlong, vFW.y) / fTile;
        vec3 fWall = texture(uLayers, vec3(fUv, vFLayer)).rgb * vFTint;
        vec3 fAlb = fWall;
        if (fRoof) fAlb = texture(uLayers, vec3(fUv, ${LAYER.concrete}.0)).rgb * mix(vFTint, vec3(0.82, 0.8, 0.77), 0.75);
        float fRough = 0.9;
        float fMetal = 0.0;
        vec3 fEm = vec3(0.0);
        // weathering: darker near the ground, damp streaks
        if (!fRoof) fAlb *= mix(0.78, 1.0, smoothstep(0.0, 1.2, vFW.y));
        float kind = vF0.w;
        float seed = vF1.w;
        if (!fRoof && kind > 0.5) {
          float pitch = vF0.y;
          float nCols = vF0.z;
          float floorH = vF1.x;
          float groundH = vF1.y;
          float topY = vF1.z;
          vec2 g = vec2((fAlong - vF0.x) / pitch, (vFW.y - groundH) / floorH);
          vec2 cell = floor(g);
          vec2 f = fract(g);
          float inside = step(0.0, g.x) * step(g.x, nCols - 0.001) * step(0.0, g.y) * step(vFW.y, topY);
          float h1 = cHash(cell + seed * 7.3);
          float h2 = cHash(cell.yx * 1.7 + seed * 3.1);
          float h3 = cHash(vec2(cell.y, seed));
          vec2 lo = vec2(0.22, 0.27);
          vec2 hi = vec2(0.78, 0.8);
          float lit = 0.55;
          if (kind == ${FK.office}.0) { lo = vec2(0.02, 0.24); hi = vec2(0.98, 0.86); lit = 0.45; }
          else if (kind == ${FK.curtain}.0) { lo = vec2(0.0, 0.14); hi = vec2(1.0, 1.0); lit = 0.4; }
          else if (kind == ${FK.oldhouse}.0) { lo = vec2(0.3, 0.24); hi = vec2(0.7, 0.76); lit = 0.5; }
          else if (kind == ${FK.shed}.0) { lo = vec2(0.08, 0.72); hi = vec2(0.92, 0.88); lit = 0.15; inside *= step(topY - floorH, vFW.y); }
          float win = cRect(f, lo, hi) * inside;
          float fr = 0.045;
          float frame = cRect(f, lo - fr, hi + vec2(fr, fr * 0.6)) * inside * (1.0 - win);
          // balcony recess on apartments: every other column is a darker recess with a railing
          float recess = 0.0;
          if (kind == ${FK.apart}.0 && mod(cell.x, 3.0) == 1.0) { recess = cRect(f, vec2(0.04, 0.0), vec2(0.96, 0.92)) * inside; }
          vec3 frameCol = kind == ${FK.curtain}.0 ? vec3(0.62, 0.65, 0.68) : (kind == ${FK.office}.0 ? vec3(0.55, 0.58, 0.6) : vec3(0.92, 0.9, 0.85));
          if (kind == ${FK.oldhouse}.0) frameCol = mix(vec3(0.18, 0.42, 0.34), vec3(0.22, 0.33, 0.55), step(0.5, cHash(vec2(seed, 2.0))));
          // glass: dark, a little sky in the upper pane
          vec3 glass = mix(vec3(0.05, 0.06, 0.07), vec3(0.16, 0.21, 0.26), smoothstep(lo.y, hi.y, f.y));
          if (kind == ${FK.curtain}.0) glass = mix(vec3(0.07, 0.1, 0.12), vec3(0.18, 0.26, 0.3), h2 * 0.6 + f.y * 0.4);
          // curtains / blinds inside some windows
          float isHome = float(kind == ${FK.resi}.0 || kind == ${FK.apart}.0 || kind == ${FK.oldhouse}.0);
          float curt = step(0.55, h2) * isHome;
          vec3 curtCol = mix(vec3(0.75, 0.62, 0.45), vec3(0.55, 0.3, 0.32), h3);
          glass = mix(glass, curtCol * 0.55, curt * 0.7 * step(f.y, mix(lo.y, hi.y, 0.85)));
          // grills on residential windows
          float grill = 0.0;
          if ((kind == ${FK.resi}.0 || kind == ${FK.apart}.0) && h3 > 0.35) {
            float bx = fract((fAlong - vF0.x) / 0.13);
            grill = (1.0 - cStep(0.16, bx)) * win;
            float by = fract((vFW.y - groundH) / floorH * 3.0);
            grill = max(grill, (1.0 - cStep(0.05, by)) * win);
          }
          // shutters on old houses: wooden leaves folded open beside the window
          float leaves = 0.0;
          if (kind == ${FK.oldhouse}.0) leaves = (cRect(f, vec2(lo.x - 0.17, lo.y), vec2(lo.x - 0.03, hi.y)) + cRect(f, vec2(hi.x + 0.03, lo.y), vec2(hi.x + 0.17, hi.y))) * inside;
          // sill and chajja shadow
          float sill = cRect(f, vec2(lo.x - 0.06, lo.y - 0.06), vec2(hi.x + 0.06, lo.y - fr)) * inside * isHome;
          float shade = cRect(f, vec2(lo.x - 0.08, hi.y + fr * 0.6), vec2(hi.x + 0.08, hi.y + 0.11)) * inside;
          if (kind == ${FK.office}.0 || kind == ${FK.curtain}.0) { sill = 0.0; shade = 0.0; }
          vec3 wallAlb = fAlb;
          fAlb = mix(fAlb, fAlb * 0.55, shade);
          fAlb = mix(fAlb, vec3(0.86, 0.85, 0.82), sill);
          fAlb = mix(fAlb, frameCol, frame);
          fAlb = mix(fAlb, frameCol * 0.8, leaves);
          fAlb = mix(fAlb, fAlb * 0.35, recess * (1.0 - win));
          fAlb = mix(fAlb, glass, win);
          fAlb = mix(fAlb, vec3(0.12, 0.12, 0.13), grill);
          if (kind == ${FK.curtain}.0) { fAlb = mix(vec3(0.2, 0.22, 0.24), fAlb, step(0.14, f.y)); }
          fRough = mix(fRough, 0.1, win * (1.0 - grill));
          fMetal = mix(fMetal, kind == ${FK.curtain}.0 ? 0.8 : 0.55, win * (1.0 - grill));
          float isLit = step(h1, lit) * win * (1.0 - grill * 0.7);
          vec3 lc = mix(vec3(1.0, 0.74, 0.44), vec3(0.78, 0.88, 1.0), step(0.8, h2));
          lc = mix(lc, curtCol * 1.2 + 0.2, curt * 0.6);
          fEm += isLit * lc * uNight * 1.45;
          // far away: fade the pattern to its average so it never shimmers
          float fz = smoothstep(0.22, 0.55, max(fwidth(g.x), fwidth(g.y)));
          float area = (hi.x - lo.x) * (hi.y - lo.y) * inside;
          vec3 avg = mix(wallAlb, glass, area * 0.9);
          fAlb = mix(fAlb, avg, fz);
          fEm = mix(fEm, lc * lit * area * uNight * 1.2, fz);
          fRough = mix(fRough, mix(0.9, 0.3, area), fz);
          fMetal = mix(fMetal, area * 0.4, fz);
        }
        // ground floor: shop bays / glass lobby / godown doors
        float gs = vF2.z;
        if (!fRoof && gs > 0.5 && vFW.y < vF1.y && vF2.y > 0.5) {
          float t = clamp((fAlong - vF2.x) / vF2.y, 0.0, 0.9999);
          float nb = max(vF2.w, 1.0);
          float bi = floor(t * nb);
          float bf = fract(t * nb);
          float hb = cHash(vec2(bi, seed * 11.0));
          float yy = vFW.y / vF1.y;
          if (gs == ${GS.shops}.0) {
            float open = cRect(vec2(bf, yy), vec2(0.05, 0.0), vec2(0.95, 0.76));
            float shutBottom = hb < 0.22 ? 0.0 : 0.6 + hb * 0.1;
            float shut = open * cStep(shutBottom, yy);
            float inter = open - shut;
            float sign = cRect(vec2(bf, yy), vec2(0.02, 0.79), vec2(0.98, 0.98));
            vec3 sc = vec3(cHash(vec2(bi, seed)), cHash(vec2(seed, bi)), cHash(vec2(bi + seed, 3.0)));
            sc = mix(vec3(0.75, 0.15, 0.12), sc, 0.6);
            float rib = 0.85 + 0.15 * sin(vFW.y * 60.0);
            fAlb = mix(fAlb, vec3(0.42, 0.46, 0.48) * rib, shut);
            fAlb = mix(fAlb, vec3(0.32, 0.26, 0.2), inter);
            fAlb = mix(fAlb, sc, sign);
            fEm += inter * vec3(1.0, 0.78, 0.5) * (0.18 + 1.0 * uNight);
            fEm += sign * sc * (0.04 + 1.1 * uNight);
            fRough = mix(fRough, 0.45, shut);
            fMetal = mix(fMetal, 0.4, shut);
          } else if (gs == ${GS.lobby}.0) {
            float glassL = cRect(vec2(bf, yy), vec2(0.02, 0.04), vec2(0.98, 0.9));
            float mull = 1.0 - cStep(0.03, fract(t * nb * 3.0));
            fAlb = mix(fAlb, vec3(0.1, 0.12, 0.13), glassL);
            fAlb = mix(fAlb, vec3(0.6, 0.62, 0.64), mull * glassL);
            fEm += glassL * (1.0 - mull) * vec3(1.0, 0.86, 0.66) * (0.12 + 0.9 * uNight);
            fRough = mix(fRough, 0.12, glassL);
            fMetal = mix(fMetal, 0.6, glassL);
          } else if (gs == ${GS.stilt}.0) {
            // stilt parking: dark open bays between square pillars, a tube light in each at night
            float open = cStep(0.07, bf) * (1.0 - cStep(0.93, bf)) * (1.0 - cStep(0.86, yy));
            fAlb = mix(fAlb, vec3(0.08, 0.08, 0.085) * (0.7 + 0.5 * yy), open);
            fEm += open * (1.0 - cStep(0.03, abs(yy - 0.8))) * vec3(0.9, 0.95, 1.0) * (0.2 + 1.5 * uNight);
            fEm += open * vec3(0.9, 0.85, 0.7) * 0.06 * uNight;
          } else {
            float door = cRect(vec2(bf, yy), vec2(0.12, 0.0), vec2(0.88, 0.82));
            float rib = 0.8 + 0.2 * sin(vFW.y * 40.0);
            float openD = step(0.6, hb);
            fAlb = mix(fAlb, mix(vec3(0.38, 0.42, 0.45) * rib, vec3(0.06, 0.06, 0.06), openD), door);
            fEm += door * openD * vec3(1.0, 0.8, 0.55) * 0.5 * uNight;
          }
        }
        if (fRoof) {
          // terrace: weathered concrete, damp patches, red-oxide waterproofing; parapet rim (aF0 = roof rect)
          float n = cNoise(vFW.xz * 0.35);
          fAlb *= mix(0.72, 1.05, n);
          fAlb = mix(fAlb, vec3(0.5, 0.2, 0.14), smoothstep(0.72, 0.8, cNoise(vFW.xz * 0.13 + seed * 9.0)) * 0.6);
          fAlb = mix(fAlb, fAlb * 0.6, smoothstep(0.6, 0.75, cNoise(vFW.xz * 0.5 + 3.0)) * 0.5);
          float dE = min(min(vFW.x - vF0.x, vF0.z - vFW.x), min(vFW.z - vF0.y, vF0.w - vFW.z));
          float rim = 1.0 - cStep(0.24, dE);
          fAlb *= 1.0 - (1.0 - smoothstep(0.24, 1.3, dE)) * 0.32;
          fAlb = mix(fAlb, fWall * 0.92, rim);
        }
        diffuseColor.rgb *= fAlb;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = fRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = fMetal;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += fEm;')
  }
  m.customProgramCacheKey = () => 'city-facade-v1'
  FACADE = m
  return m
}

// ------------------------------------------------------------------ roads

export const ROAD_KIND = { lanes: 0, box: 1, zebra: 2, paint: 3 } as const
export const MAX_LINES = 10

/** A painted line across a road profile: offset from the centreline, half width, dash period (0 = solid), duty, colour (0 white, 1 yellow, 2 oil stain). */
export interface PaintLine {
  off: number
  hw: number
  period: number
  duty: number
  color: 0 | 1 | 2
}

let ROAD: THREE.MeshStandardMaterial | null = null

/** Road material; `profiles` lists the painted lines of each profile id (aRd.z). */
export function roadMaterial(profiles: PaintLine[][]): THREE.MeshStandardMaterial {
  if (ROAD) return ROAD
  const asphalt = asphaltTextures()
  const m = new THREE.MeshStandardMaterial({ map: asphalt.map, roughnessMap: asphalt.orm, roughness: 1, color: '#d6d4d0' })
  const lines: THREE.Vector4[] = []
  for (const p of profiles)
    for (let i = 0; i < MAX_LINES; i++) {
      const l = p[i]
      lines.push(l ? new THREE.Vector4(l.off, l.hw, l.period, l.duty + l.color * 10) : new THREE.Vector4(0, 0, 0, 0))
    }
  const uniforms = { uLines: { value: lines } }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute vec4 aRd;
        attribute vec4 aRd2;
        varying vec4 vRd;
        flat varying vec4 vRd2;
        varying vec2 vRW;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vRd = aRd; vRd2 = aRd2;
        vRW = (modelMatrix * vec4(transformed, 1.0)).xz;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec4 uLines[${profiles.length * MAX_LINES}];
        varying vec4 vRd;
        flat varying vec4 vRd2;
        varying vec2 vRW;
        ${SHARED_GLSL}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        float rPaint = 0.0;
        float rYellow = 0.0;
        float rStain = 0.0;
        float rKind = vRd.w;
        float across = vRd.x;
        float along = vRd.y;
        if (rKind < 0.5) {
          int p = int(vRd.z + 0.5);
          for (int i = 0; i < ${MAX_LINES}; i++) {
            vec4 L = uLines[p * ${MAX_LINES} + i];
            if (L.y <= 0.0) continue;
            float d = abs(across - L.x);
            float col = floor(L.w / 10.0 + 0.001);
            if (col > 1.5) { rStain = max(rStain, (1.0 - smoothstep(0.0, L.y, d)) * 0.2); continue; }
            float mk = 1.0 - cStep(L.y, d);
            if (L.z > 0.0) {
              float ph = fract(along / L.z);
              mk *= 1.0 - cStep(fract(L.w), ph);
            }
            rPaint = max(rPaint, mk);
            rYellow = max(rYellow, mk * col);
          }
          // gutter grime along both kerbs
          float dk = min(across - vRd2.x, vRd2.y - across);
          rStain = max(rStain, (1.0 - smoothstep(0.0, 0.8, dk)) * 0.38);
        } else if (rKind < 1.5) {
          // junction box: kerb edge line where an arm is missing (bit 1 n, 2 s, 4 e, 8 w)
          vec2 q = vRd.xy;
          float hx = vRd2.x;
          float hz = vRd2.y;
          float arms = vRd2.z;
          float e = 0.0;
          if (mod(floor(arms / 1.0), 2.0) < 0.5) e = max(e, (1.0 - cStep(0.07, abs(q.y + hz - 0.32))) * (1.0 - cStep(hx - 0.3, abs(q.x))));
          if (mod(floor(arms / 2.0), 2.0) < 0.5) e = max(e, (1.0 - cStep(0.07, abs(q.y - hz + 0.32))) * (1.0 - cStep(hx - 0.3, abs(q.x))));
          if (mod(floor(arms / 4.0), 2.0) < 0.5) e = max(e, (1.0 - cStep(0.07, abs(q.x - hx + 0.32))) * (1.0 - cStep(hz - 0.3, abs(q.y))));
          if (mod(floor(arms / 8.0), 2.0) < 0.5) e = max(e, (1.0 - cStep(0.07, abs(q.x + hx - 0.32))) * (1.0 - cStep(hz - 0.3, abs(q.y))));
          rPaint = e;
          rStain = 0.14 * cNoise(vRW * 0.5) + 0.1 * (1.0 - smoothstep(0.0, 2.5, min(hx - abs(q.x), hz - abs(q.y))));
        } else if (rKind < 2.5) {
          // zebra: 0.5 m bars parallel to the traffic, inset from the kerbs
          float ph = fract(across / 1.0 + 0.25);
          float bar = cStep(0.25, ph) * (1.0 - cStep(0.75, ph));
          float inK = (1.0 - cStep(vRd2.y - 0.45, across)) * cStep(vRd2.x + 0.45, across);
          float inA = cStep(0.25, along) * (1.0 - cStep(vRd2.z - 0.25, along));
          rPaint = bar * inK * inA;
        } else {
          // solid paint (stop lines): inset a little along the road
          rPaint = cStep(0.08, along) * (1.0 - cStep(vRd2.z - 0.08, along));
        }
        // road wear, one feature per 8 m cell at most: tar patches, potholes, manhole covers
        float rPatch = 0.0;
        float rHole = 0.0;
        float rMan = 0.0;
        vec2 rD = vec2(0.0);
        if (rKind < 1.5) {
          vec2 cp = floor(vRW / 8.0);
          float h0 = cHash(cp + 17.3);
          rD = vRW - (cp + 0.25 + 0.5 * vec2(cHash(cp + 3.1), cHash(cp + 7.7))) * 8.0;
          if (h0 < 0.12) {
            vec2 hs = vec2(0.7 + 1.5 * cHash(cp + 1.9), 0.5 + 0.8 * cHash(cp + 4.4));
            float ed = (cNoise(vRW * 2.7) - 0.5) * 0.35;
            rPatch = cRect(rD, -hs - ed, hs + ed);
          } else if (h0 < 0.18) {
            float rr = 0.22 + 0.3 * cHash(cp + 5.5);
            float dd = length(rD * vec2(1.0, 1.35)) + (cNoise(vRW * 6.0) - 0.5) * 0.16;
            rHole = 1.0 - cStep(rr, dd);
            rPatch = (1.0 - cStep(rr + 0.25, dd)) * (1.0 - rHole) * 0.55;
          } else if (h0 < 0.215 && rKind < 0.5) {
            rMan = 1.0 - cStep(0.34, length(rD));
          }
        }
        rPaint *= 1.0 - rPatch * 0.8;
        rPaint *= 1.0 - rHole;
        rPaint *= 1.0 - rMan;
        // worn paint
        float wear = cNoise(vRW * 1.9) * 0.6 + cNoise(vRW * 7.3) * 0.4;
        rPaint *= smoothstep(0.18, 0.5, wear);
        vec3 pc = mix(vec3(0.9, 0.89, 0.84), vec3(0.93, 0.74, 0.22), rYellow);
        diffuseColor.rgb *= 1.0 - rStain;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.6, rPatch);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.04), rHole);
        if (rMan > 0.0) {
          float dm = length(rD);
          float ring = cStep(0.27, dm);
          float hatch = step(0.5, fract((rD.x + rD.y) * 5.0)) * 0.25 + step(0.5, fract((rD.x - rD.y) * 5.0)) * 0.25;
          vec3 iron = mix(vec3(0.15, 0.14, 0.13) * (0.85 + hatch), vec3(0.3, 0.29, 0.27), ring);
          diffuseColor.rgb = mix(diffuseColor.rgb, iron, rMan);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, pc, rPaint * 0.92);`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        roughnessFactor = mix(roughnessFactor, 0.6, rPaint);
        roughnessFactor = mix(roughnessFactor, 0.78, rPatch);
        roughnessFactor = mix(roughnessFactor, 0.3, rHole);
        roughnessFactor = mix(roughnessFactor, 0.5, rMan);`,
      )
  }
  m.customProgramCacheKey = () => 'city-road-v1'
  ROAD = m
  return m
}

// ------------------------------------------------------------------ block ground

let GROUND: THREE.MeshStandardMaterial | null = null

/** Ground between roads: grass and packed earth (aGr = how green the district is, 0..1). */
export function groundMaterial(): THREE.MeshStandardMaterial {
  if (GROUND) return GROUND
  const m = new THREE.MeshStandardMaterial({ roughness: 0.97, metalness: 0 })
  const uniforms = { uLayers: { value: cityLayers() } }
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms)
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        attribute float aGr;
        varying float vGr;
        varying vec3 vGW;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vGr = aGr;
        vGW = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform highp sampler2DArray uLayers;
        varying float vGr;
        varying vec3 vGW;
        ${SHARED_GLSL}`,
      )
      .replace(
        '#include <map_fragment>',
        `vec2 guv = vGW.xz / 3.0;
        vec3 grass = texture(uLayers, vec3(guv, ${LAYER.grass}.0)).rgb * vec3(0.95, 0.92, 0.72);
        vec3 soil = texture(uLayers, vec3(guv * 0.8, ${LAYER.soil}.0)).rgb * vec3(0.84, 0.8, 0.78);
        float n = cNoise(vGW.xz * 0.045) * 0.6 + cNoise(vGW.xz * 0.17) * 0.3 + cNoise(vGW.xz * 0.9) * 0.1;
        float gmask = smoothstep(0.45, 0.62, n + (vGr - 0.5) * 0.7);
        vec3 gc = mix(soil, grass, gmask);
        gc *= mix(0.8, 1.06, cNoise(vGW.xz * 0.08));
        diffuseColor.rgb *= gc;`,
      )
  }
  m.customProgramCacheKey = () => 'city-ground-v1'
  GROUND = m
  return m
}
