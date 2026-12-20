/**
 * The whole city around the original street: roads and sidewalks, generic buildings on every plan lot, the places
 * players visit, landmarks, the metro, traffic signals, street life and pedestrians.
 *
 * Static far geometry is merged into a few meshes per 128 m chunk (one material each); near detail (shopfronts,
 * lamps, carts, parked bikes…) is built per 64 m chunk around the focus (the player), a few chunks per frame, and
 * dropped again when it falls out of range.
 */
import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { cityDetailFor, useGraphics } from '../graphics'
import { atmo, LAMP } from '../env/atmoState'
import { LAMP_XS } from '../layout'
import { player } from '../playerState'
import { Batch } from './batch'
import { shells, type Shell } from './buildings'
import { ChunkSink } from './chunks'
import { facadeMaterial, groundMaterial, roadMaterial, uberMaterial } from './cityMats'
import { setGroup } from './collide'
import { cityFocus } from './focus'
import { groundGeometries, PROFILES } from './ground'
import { Lakes } from './Lakes'
import { setCityLights } from './lights'
import { addLandmarks, LANDMARK_LIGHTS, LANDMARK_TREES } from './landmarks'
import { addLife, lifeLayout, type Cable, type Item } from './life'
import { addLotDetail, frontFrame, lotColliders } from './lotDetail'
import { addMetro, MetroTrain } from './metro'
import { addPlaces } from './places'
import { Pedestrians } from './Pedestrians'
import { DoorMarkers, PlaceLabels } from './PlaceMarks'
import { addSignals, SignalLamps } from './signals'
import { Trees, type TreeSpec } from './trees'

type CamOverride = { pos: [number, number, number]; look: [number, number, number] }
type DevWindow = Window & { __city?: unknown; __cityCam?: CamOverride | null }

function DevHooks() {
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    if (!import.meta.env.DEV) return
    const w = window as DevWindow
    w.__city = {
      gl,
      scene,
      camera,
      /** average draw calls / triangles per frame over n frames (post-processing passes included) */
      measure: (n = 20) =>
        new Promise((resolve) => {
          gl.info.autoReset = false
          gl.info.reset()
          let k = 0
          const t0 = performance.now()
          const tick = () => {
            if (++k < n) return requestAnimationFrame(tick)
            const r = gl.info.render
            const out = {
              calls: Math.round(r.calls / n),
              triangles: Math.round(r.triangles / n),
              geometries: gl.info.memory.geometries,
              textures: gl.info.memory.textures,
              programs: gl.info.programs?.length ?? 0,
              ms: Math.round((performance.now() - t0) / n),
            }
            gl.info.autoReset = true
            resolve(out)
          }
          requestAnimationFrame(tick)
        }),
      /** force a graphics quality (the perf monitor may have dropped to low) */
      setQuality: (q: 'high' | 'low') => useGraphics.getState().setQuality(q),
      quality: () => useGraphics.getState().quality,
      /** hide / show a named top-level group (for draw-call breakdowns) */
      toggle: (name: string, v: boolean) => {
        const o = scene.getObjectByName(name)
        if (o) o.visible = v
        return !!o
      },
    }
    const prev = scene.onBeforeRender
    scene.onBeforeRender = (...args) => {
      const c = w.__cityCam
      if (c) {
        camera.position.set(c.pos[0], c.pos[1], c.pos[2])
        camera.lookAt(c.look[0], c.look[1], c.look[2])
        camera.updateMatrixWorld()
      }
      prev.apply(scene, args)
    }
    return () => {
      scene.onBeforeRender = prev
    }
  }, [gl, scene, camera])
  useFrame(() => {
    const c = import.meta.env.DEV ? (window as DevWindow).__cityCam : null
    if (c) {
      cityFocus.free = true
      // detail follows the point the camera looks at, pulled toward the camera when it is high up
      const k = Math.min(0.6, Math.max(0, (c.pos[1] - 20) / 200))
      cityFocus.x = c.look[0] + (c.pos[0] - c.look[0]) * k
      cityFocus.z = c.look[2] + (c.pos[2] - c.look[2]) * k
    } else {
      cityFocus.free = false
      cityFocus.x = player.pos.x
      cityFocus.z = player.pos.z
    }
  }, -10)
  return null
}

// ------------------------------------------------------------------ far chunks (always present)

/** Every static piece of the city, merged per 128 m chunk (two meshes each). */
function buildFar(all: Shell[]) {
  const sink = new ChunkSink()
  for (const s of all) sink.shell(s)
  addPlaces(sink)
  addLandmarks(sink)
  addMetro(sink)
  addSignals(sink)
  return sink.build()
}

// ------------------------------------------------------------------ near chunks (built around the focus)

const NEAR = 64

interface NearContent {
  i: number
  j: number
  shells: Shell[]
  items: Item[]
  cables: Cable[]
}

function nearContents(all: Shell[], items: Item[], cables: Cable[]) {
  const map = new Map<string, NearContent>()
  const get = (x: number, z: number) => {
    const i = Math.floor(x / NEAR)
    const j = Math.floor(z / NEAR)
    const k = `${i},${j}`
    let c = map.get(k)
    if (!c) map.set(k, (c = { i, j, shells: [], items: [], cables: [] }))
    return c
  }
  for (const s of all) {
    if (!s.lot) continue
    const f = frontFrame(s)
    get(f.ox, f.oz).shells.push(s)
  }
  for (const it of items) get(it.x, it.z).items.push(it)
  for (const c of cables) get((c.ax + c.bx) / 2, (c.az + c.bz) / 2).cables.push(c)
  return map
}

class NearManager {
  group = new THREE.Group()
  built = new Map<string, THREE.Mesh>()
  private b = new Batch()
  constructor(
    private contents: Map<string, NearContent>,
    private mat: THREE.Material,
  ) {
    this.group.name = 'city-near'
  }

  update(fx: number, fz: number, radius: number, budgetMs: number) {
    // drop chunks well outside the radius
    const drop = (radius + 70) ** 2
    for (const [k, m] of this.built) {
      const c = this.contents.get(k)!
      const cx = (c.i + 0.5) * NEAR
      const cz = (c.j + 0.5) * NEAR
      if ((cx - fx) ** 2 + (cz - fz) ** 2 > drop) {
        this.group.remove(m)
        m.geometry.dispose()
        this.built.delete(k)
      }
    }
    // build the nearest missing chunks within the radius, as many as the time budget allows
    const t0 = performance.now()
    const want = (radius + 32) ** 2
    for (let guard = 0; guard < 64; guard++) {
      let best: string | null = null
      let bd = Infinity
      for (const [k, c] of this.contents) {
        if (this.built.has(k)) continue
        const cx = (c.i + 0.5) * NEAR
        const cz = (c.j + 0.5) * NEAR
        const d = (cx - fx) ** 2 + (cz - fz) ** 2
        if (d < want && d < bd) {
          bd = d
          best = k
        }
      }
      if (!best) return
      this.buildChunk(best)
      if (performance.now() - t0 > budgetMs) return
    }
  }

  private buildChunk(k: string) {
    const c = this.contents.get(k)!
    const b = this.b
    b.reset()
    for (const s of c.shells) addLotDetail(b, s)
    addLife(b, c.items, c.cables)
    const g = b.build() ?? new THREE.BufferGeometry()
    const m = new THREE.Mesh(g, this.mat)
    m.castShadow = true
    m.receiveShadow = true
    m.matrixAutoUpdate = false
    this.built.set(k, m)
    this.group.add(m)
  }

  dispose() {
    for (const m of this.built.values()) m.geometry.dispose()
    this.built.clear()
  }
}

// ------------------------------------------------------------------ the city

export function City() {
  const quality = useGraphics((s) => s.quality)
  const knobs = cityDetailFor(quality)
  const geo = useMemo(() => groundGeometries(), [])
  const all = useMemo(() => shells(), [])
  const far = useMemo(() => buildFar(all), [all])
  const life = useMemo(() => lifeLayout(all), [all])
  const roadMat = useMemo(() => roadMaterial(PROFILES), [])
  const uber = useMemo(() => uberMaterial(), [])
  const groundMat = useMemo(() => groundMaterial(), [])
  const facade = useMemo(() => facadeMaterial(), [])
  useEffect(() => setGroup('city:lotdetail', lotColliders(all)), [all])
  const trees = useMemo<TreeSpec[]>(
    () => [
      ...life.items.filter((i) => i.kind === 'tree').map((i) => ({ x: i.x, z: i.z, s: i.a, gulmohar: i.b === 'g', seed: i.seed })),
      ...LANDMARK_TREES,
    ],
    // LANDMARK_TREES is filled by buildFar
    [life, far], // eslint-disable-line react-hooks/exhaustive-deps
  )
  useMemo(
    () =>
      setCityLights([
        ...LAMP_XS.map((x) => ({ x, y: LAMP.headY, z: LAMP.headZ })),
        ...life.lights,
        ...LANDMARK_LIGHTS.filter((l) => l.y < 20),
      ]),
    [life, far], // LANDMARK_LIGHTS is filled by buildFar
  )
  const near = useMemo(() => new NearManager(nearContents(all, life.items, life.cables), uber), [all, life, uber])
  useEffect(() => () => near.dispose(), [near])
  const first = useRef(true)
  const farRef = useRef<THREE.Group>(null!)
  const farTick = useRef(0)
  useFrame(({ camera }) => {
    // the first frame builds everything close by at once; after that a few ms per frame
    near.update(cityFocus.x, cityFocus.z, knobs.near, first.current ? 400 : 5)
    first.current = false
    // far chunks wholly inside the fog wall are hidden (they would draw as flat fog colour anyway)
    if (--farTick.current > 0) return
    farTick.current = 6
    const lim = atmo.fogFar * 1.3 // fog runs on view depth, which is shorter than distance off-axis
    const p = camera.position
    for (const g of farRef.current.children) {
      const s = (g.children[0] as THREE.Mesh | undefined)?.geometry
      if (!s) continue
      if (!s.boundingSphere) s.computeBoundingSphere()
      const b = s.boundingSphere!
      const v = Math.hypot(b.center.x - p.x, b.center.z - p.z) - b.radius < lim
      if (g.visible !== v) g.visible = v
    }
  })
  return (
    <group name="city">
      <group name="city-ground">
        <mesh geometry={geo.ground} material={groundMat} receiveShadow />
        <mesh geometry={geo.roads} material={roadMat} receiveShadow />
        <mesh geometry={geo.streets} material={uber} receiveShadow castShadow />
      </group>
      <group name="city-far" ref={farRef}>
        {far.map((c) => (
          <group key={c.key}>
            {c.shells && <mesh geometry={c.shells} material={facade} castShadow receiveShadow />}
            {c.kit && <mesh geometry={c.kit} material={uber} castShadow receiveShadow />}
          </group>
        ))}
      </group>
      <primitive object={near.group} />
      <group name="city-trees">
        <Trees trees={trees} nearRadius={quality === 'high' ? 110 : 65} quality={quality} />
      </group>
      <group name="city-live">
        <MetroTrain mat={uber} />
        <SignalLamps />
        <Lakes />
        <DoorMarkers />
        <PlaceLabels radius={quality === 'high' ? 120 : 75} />
        <Pedestrians count={knobs.peds} radius={quality === 'high' ? 95 : 60} />
      </group>
      <DevHooks />
    </group>
  )
}
