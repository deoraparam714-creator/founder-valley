/**
 * Where live state lives: Upstash Redis over its REST API (works from Vercel Edge, shared by every
 * server instance), or an in-memory stand-in for a single long-running server (the Vite dev / preview
 * server), so two tabs on localhost can meet without any account.
 *
 * Both take a batch of Redis commands and return their results in order (one HTTP round trip on Upstash).
 * Only the handful of commands /api/live needs are supported in memory.
 */
import type { Env } from './http'

export type Cmd = (string | number)[]

export interface Store {
  kind: 'redis' | 'memory'
  /** run commands in order; results in order. Throws if the store is unreachable or a command fails. */
  pipe(cmds: Cmd[]): Promise<unknown[]>
}

/** Upstash's own variable names, or the ones Vercel's Upstash (KV) integration sets. */
export function redisConfig(env: Env): { url: string; token: string } | null {
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL || '').trim().replace(/\/$/, '')
  const token = (env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN || '').trim()
  return url && token ? { url, token } : null
}

export function upstash(url: string, token: string): Store {
  return {
    kind: 'redis',
    async pipe(cmds) {
      if (!cmds.length) return []
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), 5000)
      try {
        const res = await fetch(`${url}/pipeline`, {
          method: 'POST',
          signal: ctrl.signal,
          headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
          body: JSON.stringify(cmds.map((c) => c.map(String))),
        })
        if (!res.ok) throw new Error(`live store HTTP ${res.status}`)
        const out: { result?: unknown; error?: string }[] = await res.json()
        return out.map((r) => {
          if (r?.error) throw new Error(`live store: ${String(r.error).slice(0, 80)}`)
          return r?.result ?? null
        })
      } finally {
        clearTimeout(timer)
      }
    },
  }
}

// ────────────────────────────────────────────────────────────── in memory (one server only)

type Val = { kind: 'str'; v: string } | { kind: 'hash'; v: Map<string, string> } | { kind: 'list'; v: string[] }

class Memory implements Store {
  readonly kind = 'memory' as const
  private data = new Map<string, Val>()
  private exp = new Map<string, number>()
  private swept = 0

  private live(key: string, now: number) {
    const e = this.exp.get(key)
    if (e !== undefined && e <= now) {
      this.data.delete(key)
      this.exp.delete(key)
    }
    return this.data.get(key)
  }
  private sweep(now: number) {
    if (now - this.swept < 30_000) return
    this.swept = now
    for (const [k, e] of this.exp) if (e <= now) (this.data.delete(k), this.exp.delete(k))
  }
  private typed<K extends Val['kind']>(key: string, kind: K, now: number, create: boolean): Extract<Val, { kind: K }> | undefined {
    const v = this.live(key, now)
    if (v && v.kind !== kind) throw new Error('WRONGTYPE')
    if (v || !create) return v as Extract<Val, { kind: K }> | undefined
    const fresh = (kind === 'hash' ? { kind, v: new Map() } : kind === 'list' ? { kind, v: [] } : { kind, v: '' }) as Extract<Val, { kind: K }>
    this.data.set(key, fresh)
    return fresh
  }

  async pipe(cmds: Cmd[]): Promise<unknown[]> {
    const now = Date.now()
    this.sweep(now)
    return cmds.map((c) => this.run(c.map(String), now))
  }

  private run([op, key, ...a]: string[], now: number): unknown {
    switch (op.toUpperCase()) {
      case 'PING':
        return 'PONG'
      case 'GET': {
        const v = this.typed(key, 'str', now, false)
        return v ? v.v : null
      }
      case 'SET': {
        this.data.set(key, { kind: 'str', v: a[0] })
        this.exp.delete(key)
        const ex = a.findIndex((x) => x.toUpperCase() === 'EX')
        if (ex >= 0) this.exp.set(key, now + Number(a[ex + 1]) * 1000)
        return 'OK'
      }
      case 'INCR': {
        const v = this.typed(key, 'str', now, true)!
        v.v = String((Number(v.v) || 0) + 1)
        return Number(v.v)
      }
      case 'DEL':
        return [key, ...a].reduce((n, k) => (this.live(k, now) ? (this.data.delete(k), this.exp.delete(k), n + 1) : n), 0)
      case 'EXPIRE': {
        if (!this.live(key, now)) return 0
        this.exp.set(key, now + Number(a[0]) * 1000)
        return 1
      }
      case 'HSET': {
        const h = this.typed(key, 'hash', now, true)!
        let added = 0
        for (let i = 0; i + 1 < a.length; i += 2) {
          if (!h.v.has(a[i])) added++
          h.v.set(a[i], a[i + 1])
        }
        return added
      }
      case 'HGETALL': {
        const h = this.typed(key, 'hash', now, false)
        return h ? [...h.v].flat() : []
      }
      case 'HDEL': {
        const h = this.typed(key, 'hash', now, false)
        if (!h) return 0
        const n = a.reduce((n, f) => (h.v.delete(f) ? n + 1 : n), 0)
        if (!h.v.size) this.data.delete(key)
        return n
      }
      case 'LPUSH': {
        const l = this.typed(key, 'list', now, true)!
        for (const x of a) l.v.unshift(x)
        return l.v.length
      }
      case 'LTRIM': {
        const l = this.typed(key, 'list', now, false)
        if (l) l.v = l.v.slice(...range(l.v.length, Number(a[0]), Number(a[1])))
        return 'OK'
      }
      case 'LRANGE': {
        const l = this.typed(key, 'list', now, false)
        return l ? l.v.slice(...range(l.v.length, Number(a[0]), Number(a[1]))) : []
      }
      default:
        throw new Error(`memory store: ${op} not supported`)
    }
  }
}

/** Redis-style inclusive [start, stop] (negative = from the end) → slice arguments */
function range(len: number, start: number, stop: number): [number, number] {
  const s = start < 0 ? Math.max(0, len + start) : start
  const e = stop < 0 ? len + stop : stop
  return [s, Math.max(s, e + 1)]
}

let mem: Memory | null = null
/** One per server process: every request on this server sees the same rooms. */
export function memory(): Store {
  return (mem ??= new Memory())
}
