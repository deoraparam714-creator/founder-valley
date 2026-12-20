/**
 * /api/live: other players in the city (ghosts), who is in a place, room chat, and the live counter.
 * Runs on Vercel Edge (api/live.ts) and in the Vite dev / preview server (vite.config.ts).
 *
 * GET  → { live, reason?, store?, maxRoom? }: is live play available here?
 * POST → one of: tick (position + room poll), say, claim (run the counter), release, leave.
 *
 * Storage (Redis keys; all expire on their own):
 *   fvl:g            hash  public id → {x, z, h, v, t, n}        players on the street (positions)
 *   fvl:r:<place>:p  hash  public id → {n, k, t, ty}             who is in a place; k = counter claim time
 *   fvl:r:<place>:m  list  newest-first JSON messages            LTRIM to 50, EXPIRE 30 min
 *   fvl:rl:*         counters                                    message rate limits, per minute
 * A tick is ONE pipeline of 2–5 commands; a message adds two pipelines (limits + push). Stale entries are
 * filtered on read and deleted lazily. The live keeper is whoever in the room holds the EARLIEST valid,
 * server-signed claim and polled in the last 20 s: no locks, no extra keys, nothing to clean up.
 *
 * Protections: same-origin only; 4 KB bodies; private player ids are never shown to anyone (others see a
 * hash); per-IP and per-player request caps in memory; message caps per player, per IP and per room in the
 * store; every message and name is cleaned (links, contact details, profanity) here, on the server.
 */
import { PLACE_BY_ID } from '../../game/places'
import { cleanName, cleanText } from '../filter'
import { GHOST_VEHICLES, LIVE, type Claim, type Ghost, type GhostVehicle, type LiveMsg, type Person, type RoomView } from '../protocol'
import { localLimit, num, reply, sameSite, sha, sign, visitorId, type Env } from './http'
import { memory, redisConfig, upstash, type Cmd, type Store } from './store'

const MAX_BODY = 4096
const PID = /^[a-z0-9]{16,40}$/
const ROOM_ID = /^[a-z0-9-]{2,24}$/
const BOUND = 420 // metres: the city is ~690 × 565, centred near the origin

const key = {
  ghosts: 'fvl:g',
  who: (room: string) => `fvl:r:${room}:p`,
  msgs: (room: string) => `fvl:r:${room}:m`,
}

const off = (v: string | undefined) => /^(0|false|off|no)$/i.test((v ?? '').trim())

interface Config {
  store: Store | null
  reason?: string
  maxRoom: number
}

function config(env: Env): Config {
  const maxRoom = Math.min(100, num(env.LIVE_MAX_ROOM, 12))
  if (off(env.LIVE_ENABLED)) return { store: null, reason: 'Live play is switched off on this server.', maxRoom }
  const r = redisConfig(env)
  if (r) return { store: upstash(r.url, r.token), maxRoom }
  // In memory only on a single long-running server that says so (the Vite dev / preview server sets it).
  // Serverless instances don't share memory, so pretending there would split players into islands.
  if (env.LIVE_MEMORY === '1') return { store: memory(), maxRoom }
  return { store: null, reason: 'Live play needs a shared store: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN on the server.', maxRoom }
}

let procSecret = ''
function secret(env: Env) {
  const r = redisConfig(env)
  return env.LIVE_SECRET || (r ? `upstash:${r.token}` : '') || (procSecret ||= `${crypto.randomUUID()}${crypto.randomUUID()}`)
}

/** Is the store answering? Cached per server instance (1 min when fine, 15 s after a failure). */
let health: { ok: boolean; at: number } | null = null
async function healthy(store: Store) {
  const now = Date.now()
  if (health && now - health.at < (health.ok ? 60_000 : 15_000)) return health.ok
  let ok = false
  try {
    ok = (await store.pipe([['PING']]))[0] === 'PONG'
  } catch {
    ok = false
  }
  health = { ok, at: now }
  return ok
}

async function readCapped(req: Request, max: number): Promise<string | null> {
  if (!req.body) return ''
  const reader = req.body.getReader()
  const parts: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > max) {
      void reader.cancel().catch(() => {})
      return null
    }
    parts.push(value)
  }
  const all = new Uint8Array(size)
  let o = 0
  for (const p of parts) (all.set(p, o), (o += p.byteLength))
  return new TextDecoder().decode(all)
}

const rid = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => (b % 36).toString(36)).join('')

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false
  let d = 0
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return d === 0
}

// ────────────────────────────────────────────────────────────── parsing what the client sends

const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

function cleanPos(raw: any): { x: number; z: number; h: number; v: GhostVehicle | null } | null {
  if (!raw || !finite(raw.x) || !finite(raw.z) || !finite(raw.h)) return null
  if (Math.abs(raw.x) > BOUND || Math.abs(raw.z) > BOUND) return null
  const v = GHOST_VEHICLES.includes(raw.v) ? (raw.v as GhostVehicle) : null
  const h = Math.atan2(Math.sin(raw.h), Math.cos(raw.h))
  return { x: Math.round(raw.x * 10) / 10, z: Math.round(raw.z * 10) / 10, h: Math.round(h * 100) / 100, v }
}

function roomId(raw: unknown): string | null {
  return typeof raw === 'string' && ROOM_ID.test(raw) && PLACE_BY_ID[raw] ? raw : null
}

function claimOf(raw: any): Claim | null {
  if (!raw || typeof raw !== 'object' || typeof raw.room !== 'string' || !finite(raw.kt) || typeof raw.ks !== 'string') return null
  return { room: raw.room, kt: raw.kt, ks: raw.ks.slice(0, 64) }
}

// ────────────────────────────────────────────────────────────── reading what the store holds

interface Presence {
  n: string
  /** claim time (0: a visitor) */
  k: number
  /** last poll */
  t: number
  /** last keystroke */
  ty: number
}

function parse<T>(s: unknown): T | null {
  if (typeof s !== 'string') return null
  try {
    return JSON.parse(s) as T
  } catch {
    return null
  }
}

/** Fresh people in a room (and the long-gone ones to delete). */
function people(flat: unknown, now: number) {
  const fresh = new Map<string, Presence>()
  const dead: string[] = []
  const arr = Array.isArray(flat) ? (flat as string[]) : []
  for (let i = 0; i + 1 < arr.length; i += 2) {
    const p = parse<Presence>(arr[i + 1])
    const age = p ? now - p.t : Infinity
    if (!p || age > 60_000) dead.push(arr[i])
    else if (age <= (p.k > 0 ? LIVE.KEEPER_TTL_MS : LIVE.VISITOR_TTL_MS)) fresh.set(arr[i], p)
  }
  return { fresh, dead }
}

/** The live keeper: the earliest claim among people still polling. */
function keeperOf(fresh: Map<string, Presence>): ({ id: string } & Presence) | null {
  let best: ({ id: string } & Presence) | null = null
  for (const [id, p] of fresh) {
    if (!(p.k > 0)) continue
    if (!best || p.k < best.k || (p.k === best.k && id < best.id)) best = { id, ...p }
  }
  return best
}

function view(room: string, fresh: Map<string, Presence>, msgs: LiveMsg[], now: number): RoomView {
  const k = keeperOf(fresh)
  const here: Person[] = [...fresh].map(([id, p]) => ({ id, n: p.n, k: id === k?.id, ty: now - p.ty < LIVE.TYPING_MS }))
  return { id: room, keeper: k ? { id: k.id, n: k.n } : null, here, msgs }
}

function messages(raw: unknown, since: number): LiveMsg[] {
  const arr = Array.isArray(raw) ? raw : []
  const out: LiveMsg[] = []
  for (const s of arr) {
    const m = parse<LiveMsg>(s)
    if (m && typeof m.id === 'string' && finite(m.at) && m.at > since) out.push(m)
  }
  return out.reverse() // stored newest first
}

// ────────────────────────────────────────────────────────────── the endpoint

export async function handleLive(req: Request, env: Env): Promise<Response> {
  const cfg = config(env)

  if (req.method === 'GET') {
    if (!cfg.store) return reply(200, { live: false, reason: cfg.reason })
    if (!(await healthy(cfg.store))) return reply(200, { live: false, reason: 'The live store is not answering right now.' })
    return reply(200, { live: true, store: cfg.store.kind, maxRoom: cfg.maxRoom })
  }
  if (req.method !== 'POST') return reply(405, { error: 'method' }, { allow: 'GET, POST' })
  if (!sameSite(req, env)) return reply(403, { error: 'origin' })
  const store = cfg.store
  if (!store) return reply(503, { error: 'live off', reason: cfg.reason })

  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return reply(413, { error: 'too large' })
  const text = await readCapped(req, MAX_BODY)
  if (text === null) return reply(413, { error: 'too large' })
  let body: any
  try {
    body = JSON.parse(text)
  } catch {
    return reply(400, { error: 'bad json' })
  }
  if (!body || typeof body !== 'object' || typeof body.pid !== 'string' || !PID.test(body.pid)) return reply(400, { error: 'bad request' })

  // Request caps per server instance (free). A player polls ~30 times a minute.
  const who = await visitorId(req, env)
  const now = Date.now()
  if (!localLimit(`ip:${who}`, num(env.LIVE_IP_PER_MINUTE, 900), 60_000, now) || !localLimit(`pid:${body.pid}`, num(env.LIVE_PLAYER_PER_MINUTE, 90), 60_000, now)) {
    return reply(429, { error: 'slow down' }, { 'retry-after': '10' })
  }

  // Everyone else only ever sees this hash of the private player id.
  const pub = await sha(`pub:${body.pid}`, 5)
  const name = `${cleanName(body.name, LIVE.NAME_MAX)} #${pub.slice(0, 3).toUpperCase()}`
  const me = { id: pub, n: name }
  const ctx: Ctx = { env, store, cfg, pub, name, me, who, now }
  try {
    switch (body.op) {
      case 'tick':
        return await tick(ctx, body)
      case 'say':
        return await say(ctx, body)
      case 'claim':
        return await claim(ctx, body)
      case 'release':
        return await release(ctx, body)
      case 'leave':
        return await leave(ctx, body)
      default:
        return reply(400, { error: 'bad op' })
    }
  } catch (err) {
    console.warn('[live] store failed:', err instanceof Error ? err.message : err)
    return reply(503, { error: 'store' })
  }
}

interface Ctx {
  env: Env
  store: Store
  cfg: Config
  pub: string
  name: string
  me: { id: string; n: string }
  who: string
  now: number
}

/** The claim time this client may present for this room (0: none, or forged). */
async function validClaim(c: Ctx, raw: unknown, room: string): Promise<number> {
  const cl = claimOf(raw)
  if (!cl || cl.room !== room || cl.kt > c.now + 5000 || cl.kt < c.now - 86_400_000) return 0
  return safeEqual(await sign(secret(c.env), `${room}|${c.pub}|${cl.kt}`), cl.ks) ? cl.kt : 0
}

const presence = (c: Ctx, k: number, typing = false) => JSON.stringify({ n: c.name, k, t: c.now, ty: typing ? c.now : 0 })

function sysMsg(c: Ctx, text: string): LiveMsg {
  return { id: rid(), at: c.now, from: c.pub, n: c.name, r: 's', text }
}
const push = (room: string, m: LiveMsg): Cmd[] => [
  ['LPUSH', key.msgs(room), JSON.stringify(m)],
  ['LTRIM', key.msgs(room), 0, LIVE.ROOM_KEEP - 1],
  ['EXPIRE', key.msgs(room), LIVE.ROOM_TTL_S],
]

async function tick(c: Ctx, body: any) {
  const pos = cleanPos(body.pos)
  const r = body.room && typeof body.room === 'object' ? body.room : null
  const room = r ? roomId(r.id) : null
  const maint = !((Number(body.n) || 0) % 10) // refresh expiries on every 10th tick
  const cmds: Cmd[] = []
  let gi = -1
  let pi = -1
  if (pos) {
    cmds.push(['HSET', key.ghosts, c.pub, JSON.stringify({ ...pos, t: c.now, n: c.name })])
    gi = cmds.push(['HGETALL', key.ghosts]) - 1
    if (maint) cmds.push(['EXPIRE', key.ghosts, 300])
  }
  const after = r && finite(r.after) && r.after > 0 ? r.after : 0
  if (room) {
    let kt = await validClaim(c, r.claim, room)
    if (kt) {
      // A claim only lasts while its holder keeps polling: if you went quiet and someone else took the
      // counter meanwhile, your old claim is void (even though it is earlier). Keepers pay one extra round trip.
      const { fresh } = people((await c.store.pipe([['HGETALL', key.who(room)]]))[0], c.now)
      const mine = fresh.get(c.pub)
      fresh.delete(c.pub)
      if (keeperOf(fresh) && mine?.k !== kt) kt = 0
    }
    cmds.push(['HSET', key.who(room), c.pub, presence(c, kt, r.typing === true)])
    pi = cmds.push(['HGETALL', key.who(room)]) - 1
    cmds.push(['LRANGE', key.msgs(room), 0, after ? 19 : 29])
    if (maint) cmds.push(['EXPIRE', key.who(room), 120])
  }
  if (!cmds.length) return reply(200, { ok: true, now: c.now, me: c.me })
  const out = await c.store.pipe(cmds)
  const later: Cmd[] = []
  const res: Record<string, unknown> = { ok: true, now: c.now, me: c.me }

  if (gi >= 0 && pos) {
    const flat = Array.isArray(out[gi]) ? (out[gi] as string[]) : []
    const near: (Ghost & { d: number })[] = []
    const dead: string[] = []
    for (let i = 0; i + 1 < flat.length; i += 2) {
      const id = flat[i]
      if (id === c.pub) continue
      const g = parse<Omit<Ghost, 'id'>>(flat[i + 1])
      const age = g && finite(g.t) ? c.now - g.t : Infinity
      if (!g || age > 60_000) {
        dead.push(id)
        continue
      }
      if (age > LIVE.GHOST_TTL_MS) continue
      const d = Math.hypot(g.x - pos.x, g.z - pos.z)
      if (d <= LIVE.GHOST_RADIUS) near.push({ id, n: String(g.n).slice(0, 40), x: g.x, z: g.z, h: g.h, v: g.v ?? null, t: g.t, d })
    }
    near.sort((a, b) => a.d - b.d)
    res.ghosts = near.slice(0, LIVE.GHOST_MAX).map(({ d: _d, ...g }) => g)
    if (dead.length) later.push(['HDEL', key.ghosts, ...dead.slice(0, 50)])
  }

  if (pi >= 0 && room) {
    const added = Number(out[pi - 1]) === 1
    const { fresh, dead } = people(out[pi], c.now)
    const others = [...fresh.keys()].filter((id) => id !== c.pub).length
    if (added && others >= c.cfg.maxRoom) {
      // Packed: don't join. The game shows the AI keeper instead.
      later.push(['HDEL', key.who(room), c.pub])
      fresh.delete(c.pub)
      res.room = { ...view(room, fresh, [], c.now), full: true }
    } else {
      const since = after ? after - 5000 : c.now - LIVE.JOIN_HISTORY_MS
      res.room = view(room, fresh, messages(out[pi + 1], Math.max(since, c.now - LIVE.ROOM_TTL_S * 1000)), c.now)
    }
    if (dead.length) later.push(['HDEL', key.who(room), ...dead.slice(0, 50)])
  }
  if (later.length) await c.store.pipe(later)
  return reply(200, res)
}

async function say(c: Ctx, body: any) {
  const room = roomId(body.room)
  if (!room) return reply(400, { error: 'bad room' })
  const text = cleanText(body.text, LIVE.MSG_MAX)
  if (!text) return reply(400, { error: 'empty' })
  const minute = Math.floor(c.now / 60_000)
  const limits = [
    { k: `fvl:rl:m:${c.pub}:${minute}`, max: num(c.env.LIVE_MSG_PER_MINUTE, 10) },
    { k: `fvl:rl:mi:${c.who}:${minute}`, max: num(c.env.LIVE_IP_MSG_PER_MINUTE, 40) },
    { k: `fvl:rl:mr:${room}:${minute}`, max: num(c.env.LIVE_ROOM_MSG_PER_MINUTE, 60) },
  ]
  const out = await c.store.pipe([...limits.flatMap((l): Cmd[] => [['INCR', l.k], ['EXPIRE', l.k, 90]]), ['HGETALL', key.who(room)]])
  if (limits.some((l, i) => Number(out[i * 2]) > l.max)) {
    const retry = 60 - Math.floor((c.now % 60_000) / 1000)
    return reply(429, { error: 'slow down', retry }, { 'retry-after': String(retry) })
  }
  const { fresh } = people(out[limits.length * 2], c.now)
  if (!fresh.has(c.pub)) return reply(409, { error: 'not here' })
  const k = keeperOf(fresh)
  const msg: LiveMsg = { id: rid(), at: c.now, from: c.pub, n: c.name, r: k?.id === c.pub ? 'k' : 'v', text }
  await c.store.pipe(push(room, msg))
  return reply(200, { ok: true, msg })
}

async function claim(c: Ctx, body: any) {
  const room = roomId(body.room)
  if (!room || !PLACE_BY_ID[room].counter) return reply(400, { error: 'no counter here' })
  const minute = Math.floor(c.now / 60_000)
  const rl = `fvl:rl:c:${c.pub}:${minute}`
  const out = await c.store.pipe([['INCR', rl], ['EXPIRE', rl, 90], ['HGETALL', key.who(room)]])
  if (Number(out[0]) > 6) return reply(429, { error: 'slow down', retry: 30 })
  const { fresh } = people(out[2], c.now)
  if (!fresh.has(c.pub)) return reply(409, { error: 'not here' })
  const cur = keeperOf(fresh)
  if (cur && cur.id !== c.pub) return reply(200, { ok: false, keeper: { id: cur.id, n: cur.n } })
  const kt = cur?.id === c.pub ? cur.k : c.now
  const sig = await sign(secret(c.env), `${room}|${c.pub}|${kt}`)
  if (!cur) {
    await c.store.pipe([
      ['HSET', key.who(room), c.pub, presence(c, kt)],
      ['EXPIRE', key.who(room), 120],
      ...push(room, sysMsg(c, `${c.name} is at the counter now.`)),
    ])
  }
  return reply(200, { ok: true, claim: { room, kt, ks: sig } satisfies Claim })
}

async function release(c: Ctx, body: any) {
  const room = roomId(body.room)
  if (!room) return reply(400, { error: 'bad room' })
  const out = await c.store.pipe([['HGETALL', key.who(room)]])
  const { fresh } = people(out[0], c.now)
  const was = keeperOf(fresh)?.id === c.pub
  await c.store.pipe([['HSET', key.who(room), c.pub, presence(c, 0)], ...(was ? push(room, sysMsg(c, `${c.name} closed the counter.`)) : [])])
  return reply(200, { ok: true })
}

async function leave(c: Ctx, body: any) {
  const room = roomId(body.room)
  const cmds: Cmd[] = []
  if (body.street === true) cmds.push(['HDEL', key.ghosts, c.pub])
  if (room) cmds.push(['HGETALL', key.who(room)], ['HDEL', key.who(room), c.pub])
  if (!cmds.length) return reply(200, { ok: true })
  const out = await c.store.pipe(cmds)
  if (room) {
    const { fresh } = people(out[cmds.length - 2], c.now)
    const k = keeperOf(fresh)
    // a leave carries no name (a closing tab's beacon): use the one the room knows
    if (k?.id === c.pub) {
      const name = k.n || c.name
      await c.store.pipe(push(room, sysMsg({ ...c, name }, `${name} closed the counter.`)))
    }
  }
  return reply(200, { ok: true })
}
