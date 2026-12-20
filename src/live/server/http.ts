/**
 * Small server helpers for /api/live (Edge-safe: fetch, Response, crypto.subtle, no Node APIs).
 * Same rules as the AI endpoint: same-origin only, hashed IPs, numbers from env with defaults.
 */
export type Env = Record<string, string | undefined>

export function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })
}

export const num = (v: string | undefined, d: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : d
}

/** Only the page the game is served from (or LIVE_ALLOWED_ORIGINS / AI_ALLOWED_ORIGINS) may call. */
export function sameSite(req: Request, env: Env) {
  const origin = req.headers.get('origin')
  if (!origin) return false
  const allowed = (env.LIVE_ALLOWED_ORIGINS || env.AI_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().replace(/\/$/, ''))
    .filter(Boolean)
  if (allowed.length) return allowed.includes(origin)
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host')
  try {
    return !!host && new URL(origin).host === host
  } catch {
    return false
  }
}

const enc = new TextEncoder()
const hex = (b: ArrayBuffer, n: number) => [...new Uint8Array(b).slice(0, n)].map((x) => x.toString(16).padStart(2, '0')).join('')

export async function sha(s: string, bytes = 12) {
  return hex(await crypto.subtle.digest('SHA-256', enc.encode(s)), bytes)
}

/** A visitor's IP, hashed with a salt: rate limits without storing addresses. */
export async function visitorId(req: Request, env: Env) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  return sha(`${env.AI_SALT ?? 'founder-valley'}:${ip}`)
}

const keys = new Map<string, Promise<CryptoKey>>()
/** HMAC-SHA256, hex, truncated: signs counter claims so a client can't forge an earlier one. */
export async function sign(secret: string, data: string) {
  let key = keys.get(secret)
  if (!key) {
    key = crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
    keys.set(secret, key)
  }
  return hex(await crypto.subtle.sign('HMAC', await key, enc.encode(data)), 16)
}

/** Fixed per-server-instance counters (free: no store commands). Best effort, like the AI endpoint without Redis. */
const buckets = new Map<string, { n: number; reset: number }>()
let sweptAt = 0
export function localLimit(key: string, limit: number, windowMs: number, now = Date.now()): boolean {
  if (now - sweptAt > 60_000) {
    sweptAt = now
    for (const [k, b] of buckets) if (b.reset <= now) buckets.delete(k)
  }
  let b = buckets.get(key)
  if (!b || b.reset <= now) buckets.set(key, (b = { n: 0, reset: now + windowMs }))
  b.n++
  return b.n <= limit
}
