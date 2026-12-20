/**
 * Lamp bulbs across the city (street lamps, landmark lamps), as flat arrays so the atmosphere can park its few
 * real point lights under the ones nearest the focus without allocating. Filled once by City.tsx.
 */
export const CITY_LIGHTS = { x: [] as number[], y: [] as number[], z: [] as number[], n: 0 }

export function setCityLights(list: { x: number; y: number; z: number }[]) {
  CITY_LIGHTS.x.length = CITY_LIGHTS.y.length = CITY_LIGHTS.z.length = 0
  for (const l of list) {
    CITY_LIGHTS.x.push(l.x)
    CITY_LIGHTS.y.push(l.y)
    CITY_LIGHTS.z.push(l.z)
  }
  CITY_LIGHTS.n = list.length
}

/**
 * Indices of the k lights nearest (x, z) written into `out` (length k, -1 where there are fewer); `dist` is scratch
 * space of the same length. Insertion into a k-long sorted list: O(n·k), no allocation.
 */
export function nearestLights(x: number, z: number, k: number, out: Int32Array, dist: Float32Array) {
  for (let i = 0; i < k; i++) {
    out[i] = -1
    dist[i] = Infinity
  }
  const L = CITY_LIGHTS
  for (let i = 0; i < L.n; i++) {
    const dx = L.x[i] - x
    const dz = L.z[i] - z
    const d = dx * dx + dz * dz
    if (d >= dist[k - 1]) continue
    let p = k - 1
    while (p > 0 && dist[p - 1] > d) {
      dist[p] = dist[p - 1]
      out[p] = out[p - 1]
      p--
    }
    dist[p] = d
    out[p] = i
  }
}
