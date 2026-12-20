/**
 * Static city geometry is merged per 128 m chunk: one facade mesh (building shells and place buildings) and one
 * uber mesh (roof kit, place details, landmarks, metro, signal poles…). Builders ask the sink for the batch of the
 * chunk their piece stands in, so the whole city costs two draw calls per visible chunk.
 */
import * as THREE from 'three'
import { Batch } from './batch'
import { addRoofKit, buildShellChunk, chunkKey, type BoxSpec, type Shell } from './buildings'

export class ChunkSink {
  private kits = new Map<string, Batch>()
  private boxes = new Map<string, BoxSpec[]>()
  private shells = new Map<string, Shell[]>()

  /** The uber batch of the chunk containing (x, z). */
  kit(x: number, z: number): Batch {
    const k = chunkKey(x, z)
    let b = this.kits.get(k)
    if (!b) this.kits.set(k, (b = new Batch()))
    return b
  }

  /** A facade box (shell material), filed under the chunk of its centre. */
  box(s: BoxSpec) {
    const k = chunkKey((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2)
    let l = this.boxes.get(k)
    if (!l) this.boxes.set(k, (l = []))
    l.push(s)
  }

  shell(s: Shell) {
    const k = chunkKey((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2)
    let l = this.shells.get(k)
    if (!l) this.shells.set(k, (l = []))
    l.push(s)
    addRoofKit(this.kit((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2), s)
  }

  build(): { key: string; shells: THREE.BufferGeometry | null; kit: THREE.BufferGeometry | null }[] {
    const keys = new Set([...this.kits.keys(), ...this.boxes.keys(), ...this.shells.keys()])
    const out = []
    for (const key of keys) {
      const sl = this.shells.get(key) ?? []
      const bx = this.boxes.get(key) ?? []
      out.push({
        key,
        shells: sl.length || bx.length ? buildShellChunk(sl, bx) : null,
        kit: this.kits.get(key)?.build() ?? null,
      })
    }
    this.kits.clear()
    this.boxes.clear()
    this.shells.clear()
    return out
  }
}
