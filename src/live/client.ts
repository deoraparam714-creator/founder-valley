/**
 * Live play in the browser: who you are (an anonymous id per tab), the polling loop, room chat,
 * running a counter, and other players' positions for <Ghosts/>.
 *
 * One loop, one request at a time:
 *  - on the street, a `tick` with your position every 3 s (only while the tab is visible)
 *  - with a place panel open, a `tick` for the room every 2 s (4 s, then 8 s when the room goes quiet),
 *    carrying your position every 8 s so others still see you standing at the door.
 * If the server says live play is off (no shared store), nothing runs and the game uses AI keepers only.
 */
import { create } from 'zustand'
import { useGame } from '../game/store'
import { player } from '../world/playerState'
import { cleanText, latinName } from './filter'
import { GHOST_VEHICLES, LIVE, type Claim, type Ghost, type GhostVehicle, type LiveMsg, type RoomView, type StatusResponse, type TickResponse } from './protocol'

/** `VITE_LIVE_ENDPOINT=off` (or a build with `VITE_AI_ENDPOINT=off`, i.e. no server at all) turns live play off. */
const ENDPOINT: string | null = (() => {
  const v = (import.meta.env.VITE_LIVE_ENDPOINT as string | undefined)?.trim()
  if (v === 'off' || v === 'none') return null
  if (v) return v
  const ai = (import.meta.env.VITE_AI_ENDPOINT as string | undefined)?.trim()
  return ai === 'off' || ai === 'none' ? null : '/api/live'
})()

const hasWindow = typeof window !== 'undefined'

// ────────────────────────────────────────────────────────────── identity

const rand = (n: number) => {
  const a = new Uint8Array(n)
  crypto.getRandomValues(a)
  return [...a].map((b) => (b % 36).toString(36)).join('')
}

function store(kind: 'session' | 'local') {
  try {
    return kind === 'session' ? window.sessionStorage : window.localStorage
  } catch {
    return null
  }
}

let channel: BroadcastChannel | null = null

/** Anonymous player id, private to this tab (a reload keeps it; other players only ever see a hash). */
let pid = ''
function initIdentity() {
  const ss = store('session')
  pid = ss?.getItem('fv.live.pid') ?? ''
  if (!/^[a-z0-9]{24}$/.test(pid)) {
    pid = rand(24)
    ss?.setItem('fv.live.pid', pid)
  }
  // A duplicated tab copies sessionStorage: the newer tab takes a fresh id so the two don't merge.
  if (typeof BroadcastChannel === 'undefined') return
  const ch = new BroadcastChannel('fv-live')
  channel = ch
  const born = Date.now()
  ch.onmessage = (e) => {
    const m = e.data as { t: string; pid: string; born: number }
    if (m?.pid !== pid) return
    if (m.t === 'hello' && m.born > born) ch.postMessage({ t: 'taken', pid, born })
    else if (m.t === 'taken' && m.born < born) {
      pid = rand(24)
      ss?.setItem('fv.live.pid', pid)
    }
  }
  ch.postMessage({ t: 'hello', pid, born })
}

// ────────────────────────────────────────────────────────────── state

export interface Note {
  id: number
  text: string
}

export interface LiveState {
  status: 'checking' | 'on' | 'off'
  reason?: string
  maxRoom: number
  /** how other players see you ("Ravi #3FA"); known after the first tick */
  me: { id: string; n: string } | null
  /** setting: talk to AI keepers only (no live room chat, no running counters) */
  aiOnly: boolean
  /** the place whose room you are in */
  roomId: string | null
  room: RoomView | null
  /** room messages, oldest first */
  msgs: LiveMsg[]
  /** you run this room's counter */
  claim: Claim | null
  /** you asked to run the counter (kept across a hidden tab, so the claim can be renewed) */
  wantKeeper: boolean
  busyClaim: boolean
  /** one-line notices for the panel ("Asha got to the counter first.") */
  note: Note | null
  mutes: string[]
}

let noteId = 0

export const useLive = create<LiveState>(() => ({
  status: ENDPOINT ? 'checking' : 'off',
  reason: ENDPOINT ? undefined : 'This build has no server.',
  maxRoom: 12,
  me: null,
  aiOnly: hasWindow && store('local')?.getItem('fv.live.aiOnly') === '1',
  roomId: null,
  room: null,
  msgs: [],
  claim: null,
  wantKeeper: false,
  busyClaim: false,
  note: null,
  mutes: (() => {
    try {
      return hasWindow ? (JSON.parse(store('session')?.getItem('fv.live.mutes') ?? '[]') as string[]).slice(0, 200) : []
    } catch {
      return []
    }
  })(),
}))

const notify = (text: string) => useLive.setState({ note: { id: ++noteId, text } })

/** Is live room chat on right now (server says yes, and the player hasn't chosen AI keepers only)? */
export const liveChatOn = (s: LiveState) => s.status === 'on' && !s.aiOnly

// ────────────────────────────────────────────────────────────── ghosts (other players' positions)

export interface GhostInfo {
  id: string
  /** basic-Latin label for 3D text */
  label: string
  v: GhostVehicle | null
}
interface Sample {
  t: number
  x: number
  z: number
  h: number
}

/** Who is around, for React (changes only when someone appears, leaves or changes vehicle). */
export const useGhosts = create<{ roster: GhostInfo[] }>(() => ({ roster: [] }))
/** Recent positions per ghost, server time. Read every frame by <Ghosts/>; never reallocated per frame. */
export const ghostSamples = new Map<string, Sample[]>()
/** server clock minus this clock (ms), smoothed */
export const clock = { offset: 0, known: false }

function syncClock(serverNow: number) {
  const off = serverNow - Date.now()
  clock.offset = clock.known ? clock.offset * 0.8 + off * 0.2 : off
  clock.known = true
}

/** A server timestamp on this tab's clock. */
export const toLocal = (serverAt: number) => serverAt - clock.offset

/** Every public id this tab has had (normally one). */
const selfIds: Set<string> = (() => {
  if (!hasWindow) return new Set<string>()
  const w = window as unknown as { __fvLiveSelf?: Set<string> }
  return (w.__fvLiveSelf ??= new Set<string>())
})()

function ingestGhosts(list: Ghost[]) {
  const seen = new Set<string>()
  let changed = false
  const prev = useGhosts.getState().roster
  const byId = new Map(prev.map((g) => [g.id, g]))
  const next: GhostInfo[] = []
  for (const g of list) {
    // never draw yourself (the server leaves you out; this also covers an id that changed in this tab)
    if (selfIds.has(g.id)) continue
    seen.add(g.id)
    let buf = ghostSamples.get(g.id)
    if (!buf) ghostSamples.set(g.id, (buf = []))
    if (!buf.length || buf[buf.length - 1].t < g.t) {
      buf.push({ t: g.t, x: g.x, z: g.z, h: g.h })
      if (buf.length > 5) buf.shift()
    }
    const [name, tag] = g.n.split(' #')
    const info = { id: g.id, label: latinName(name ?? '', tag), v: g.v }
    const old = byId.get(g.id)
    if (!old || old.label !== info.label || old.v !== info.v) changed = true
    next.push(old && old.label === info.label && old.v === info.v ? old : info)
  }
  for (const id of ghostSamples.keys()) if (!seen.has(id)) ghostSamples.delete(id)
  if (changed || next.length !== prev.length) useGhosts.setState({ roster: next })
}

function clearGhosts() {
  ghostSamples.clear()
  if (useGhosts.getState().roster.length) useGhosts.setState({ roster: [] })
}

// ────────────────────────────────────────────────────────────── network

export class LiveHttpError extends Error {
  constructor(
    public status: number,
    public body: any,
  ) {
    super(`live HTTP ${status}`)
    this.name = 'LiveHttpError'
  }
}

async function post<T>(body: Record<string, unknown>, keepalive = false): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 8000)
  try {
    const res = await fetch(ENDPOINT!, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: ctrl.signal, keepalive })
    const json = await res.json().catch(() => null)
    if (!res.ok) throw new LiveHttpError(res.status, json)
    return json as T
  } finally {
    clearTimeout(timer)
  }
}

const myName = () => useGame.getState().founder?.name ?? 'Founder'

async function probe() {
  if (!ENDPOINT || !hasWindow) return
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 5000)
  try {
    const res = await fetch(ENDPOINT, { signal: ctrl.signal, headers: { accept: 'application/json' } })
    const ct = res.headers.get('content-type') ?? ''
    const j: StatusResponse | null = res.ok && ct.includes('json') ? await res.json() : null
    if (j?.live === true) {
      useLive.setState({ status: 'on', maxRoom: j.maxRoom ?? 12, reason: undefined })
      kick(0)
    } else useLive.setState({ status: 'off', reason: j?.reason ?? 'No live server here.' })
  } catch {
    useLive.setState({ status: 'off', reason: 'No live server here.' })
  } finally {
    clearTimeout(timer)
  }
}

// ────────────────────────────────────────────────────────────── the loop

let timer: ReturnType<typeof setTimeout> | null = null
let busy = false
let tickN = 0
let lastPosAt = 0
let lastRoomAt = 0
/** last time anything happened in the room (a message, someone came or went, you typed) */
let activityAt = 0
let typingAt = 0
let failures = 0
let pauseUntil = 0
let roomSig = ''

function kick(delay = 0) {
  if (stopped) return
  if (timer) clearTimeout(timer)
  timer = setTimeout(run, delay)
}

function roomInterval(s: LiveState) {
  if (s.room?.full) return 8000
  const quiet = Date.now() - activityAt
  // a keeper with visitors stays quick; everyone else slows down when nothing happens
  if (s.claim && (s.room?.here.length ?? 0) > 1) return LIVE.ROOM_MS
  return quiet < 30_000 ? LIVE.ROOM_IDLE_MS[0] : quiet < 120_000 ? LIVE.ROOM_IDLE_MS[1] : LIVE.ROOM_IDLE_MS[2]
}

function posNow() {
  const v = player.vehicle?.kind
  return { x: player.pos.x, z: player.pos.z, h: player.heading, v: (GHOST_VEHICLES as readonly string[]).includes(v ?? '') ? (v as GhostVehicle) : null }
}

async function run() {
  timer = null
  if (stopped) return
  const s = useLive.getState()
  if (s.status !== 'on' || !hasWindow) return
  if (document.visibilityState !== 'visible') return // visibilitychange restarts us
  const g = useGame.getState()
  if (g.phase !== 'street' || !g.founder) {
    // indoors (the course, home) or on the title screen: you vanish from the street after a few seconds
    clearGhosts()
    kick(2000)
    return
  }
  const now = Date.now()
  if (now < pauseUntil || busy) {
    kick(Math.max(250, pauseUntil - now))
    return
  }
  const inRoom = !!s.roomId && !s.aiOnly
  const posEvery = inRoom ? LIVE.GHOST_ROOM_MS : LIVE.GHOST_MS
  const posDue = now - lastPosAt >= posEvery - 60
  const roomDue = inRoom && now - lastRoomAt >= roomInterval(s) - 60
  if (!posDue && !roomDue) {
    kick(Math.max(200, Math.min(posEvery - (now - lastPosAt), inRoom ? roomInterval(s) - (now - lastRoomAt) : Infinity)))
    return
  }
  busy = true
  const roomId = s.roomId
  try {
    const body: Record<string, unknown> = { op: 'tick', pid, name: myName(), n: tickN++ }
    if (posDue) body.pos = posNow()
    if (roomDue && roomId) {
      const after = s.msgs.length ? s.msgs[s.msgs.length - 1].at : 0
      body.room = { id: roomId, after, typing: now - typingAt < 3000, ...(s.claim?.room === roomId ? { claim: s.claim } : {}) }
    }
    const res = await post<TickResponse>(body)
    failures = 0
    if (posDue) lastPosAt = now
    if (roomDue) lastRoomAt = now
    syncClock(res.now)
    const prevMe = useLive.getState().me
    selfIds.add(res.me.id)
    if (!prevMe || prevMe.id !== res.me.id || prevMe.n !== res.me.n) useLive.setState({ me: res.me })
    if (res.ghosts) ingestGhosts(res.ghosts)
    if (res.room && useLive.getState().roomId === roomId) applyRoom(res.room)
  } catch (err) {
    failures++
    if (err instanceof LiveHttpError && err.status === 503 && err.body?.error === 'live off') {
      useLive.setState({ status: 'off', reason: err.body?.reason })
      clearGhosts()
      return
    }
    // rate limited or a hiccup: back off, up to 20 s
    pauseUntil = Date.now() + (err instanceof LiveHttpError && err.status === 429 ? 10_000 : Math.min(20_000, 1000 * 2 ** failures))
  } finally {
    busy = false
  }
  kick(200)
}

function applyRoom(view: RoomView) {
  const s = useLive.getState()
  const known = new Set(s.msgs.map((m) => m.id))
  const fresh = view.msgs.filter((m) => !known.has(m.id))
  const msgs = fresh.length ? [...s.msgs, ...fresh].sort((a, b) => a.at - b.at).slice(-80) : s.msgs
  const sig = `${view.keeper?.id ?? ''}|${view.here.map((p) => p.id + (p.ty ? '*' : '')).join(',')}`
  if (fresh.length || sig !== roomSig) activityAt = Date.now()
  roomSig = sig
  const meId = s.me?.id
  let { claim, wantKeeper } = s
  if (claim && view.keeper?.id !== meId) {
    // someone else holds the counter (they claimed first, or took over while this tab was asleep)
    claim = null
    wantKeeper = false
    if (view.keeper) notify(`${view.keeper.n} is running the counter now.`)
  }
  useLive.setState({ room: view, msgs, claim, wantKeeper })
  // came back from a hidden tab with the counter free again: take it back
  if (wantKeeper && !claim && !view.keeper && !s.busyClaim && !view.full) void claimCounter()
}

let stopped = false

if (hasWindow) {
  // Hot reload in dev evaluates this module again in the same tab: stop the old copy first, so there is
  // one loop and one id per tab (two would see each other as a ghost trailing behind you).
  const w = window as unknown as { __fvLiveStop?: () => void }
  w.__fvLiveStop?.()
  w.__fvLiveStop = () => {
    stopped = true
    if (timer) clearTimeout(timer)
    timer = null
    channel?.close()
  }
  initIdentity()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    const s = useLive.getState()
    // asleep longer than the keeper timeout: the claim may have lapsed; renew it through `claim`
    if (s.claim && Date.now() - lastRoomAt > LIVE.KEEPER_TTL_MS - 3000) useLive.setState({ claim: null })
    lastRoomAt = 0
    lastPosAt = 0
    kick(0)
  })
  // closing the tab: leave the room and the street right away (otherwise you fade out in ~15 s)
  window.addEventListener('pagehide', () => {
    const s = useLive.getState()
    if (s.status !== 'on' || !ENDPOINT) return
    const body = JSON.stringify({ op: 'leave', pid, room: s.roomId ?? undefined, claim: s.claim ?? undefined, street: true })
    try {
      navigator.sendBeacon(ENDPOINT, new Blob([body], { type: 'application/json' }))
    } catch {
      // nothing to do: the server forgets us after a few seconds anyway
    }
  })
  void probe()
  if (import.meta.env.DEV) {
    ;(window as unknown as Record<string, unknown>).__live = useLive
    ;(window as unknown as Record<string, unknown>).__ghosts = useGhosts
    ;(window as unknown as Record<string, unknown>).__liveDebug = () => ({ busy, failures, pauseIn: pauseUntil - Date.now(), timer: !!timer, stopped, sinceRoom: Date.now() - lastRoomAt, sincePos: Date.now() - lastPosAt, pid })
  }
}

// ────────────────────────────────────────────────────────────── actions for the place panel

/** Walk into a place: join its room (unless AI keepers only). */
/** A leave that waits a moment, so a quick close-and-reopen (React's dev double mount) doesn't drop you. */
let pendingLeave: { room: string; timer: ReturnType<typeof setTimeout> } | null = null

export function enterRoom(id: string) {
  if (pendingLeave?.room === id) {
    clearTimeout(pendingLeave.timer)
    pendingLeave = null
  }
  const s = useLive.getState()
  if (s.roomId === id) return
  roomSig = ''
  activityAt = Date.now()
  useLive.setState({ roomId: id, room: null, msgs: [], claim: null, wantKeeper: false, note: null })
  lastRoomAt = 0
  if (liveChatOn(s)) kick(0)
}

/** Leave the place: give up the counter and drop out of the room at once. */
export function exitRoom() {
  const s = useLive.getState()
  const room = s.roomId
  useLive.setState({ roomId: null, room: null, msgs: [], claim: null, wantKeeper: false, note: null })
  if (!room || s.status !== 'on' || !ENDPOINT) return
  if (pendingLeave) {
    clearTimeout(pendingLeave.timer)
    pendingLeave = null
  }
  const claim = s.claim ?? undefined
  pendingLeave = {
    room,
    timer: setTimeout(() => {
      pendingLeave = null
      void post({ op: 'leave', pid, room, claim }, true).catch(() => {})
    }, 250),
  }
}

export type SayResult = { ok: true; msg: LiveMsg } | { ok: false; error: string }

/** Post to the room (everyone here reads it). */
export async function say(text: string): Promise<SayResult> {
  const s = useLive.getState()
  if (!s.roomId || !liveChatOn(s)) return { ok: false, error: 'Live chat is off.' }
  const clean = cleanText(text, LIVE.MSG_MAX)
  if (!clean) return { ok: false, error: 'Nothing to send.' }
  activityAt = Date.now()
  try {
    const res = await post<{ ok: true; msg: LiveMsg }>({ op: 'say', pid, name: myName(), room: s.roomId, text: clean, claim: s.claim ?? undefined })
    const cur = useLive.getState()
    if (cur.roomId === s.roomId && !cur.msgs.some((m) => m.id === res.msg.id)) useLive.setState({ msgs: [...cur.msgs, res.msg].slice(-80) })
    lastRoomAt = 0 // look for answers soon
    kick(400)
    return { ok: true, msg: res.msg }
  } catch (err) {
    if (err instanceof LiveHttpError) {
      if (err.status === 429) return { ok: false, error: `Slow down a little: try again in ${err.body?.retry ?? 30} s.` }
      if (err.status === 409) {
        lastRoomAt = 0
        kick(0)
        return { ok: false, error: 'Still walking in. Try again in a second.' }
      }
    }
    return { ok: false, error: 'Could not send. Check your connection.' }
  }
}

/** Run this place's counter: visitors then talk to you instead of the AI keeper. */
export async function claimCounter(): Promise<boolean> {
  const s = useLive.getState()
  if (!s.roomId || !liveChatOn(s) || s.busyClaim) return false
  useLive.setState({ busyClaim: true, wantKeeper: true })
  const room = s.roomId
  // wait for any tick in flight, so it can't overwrite the claim with a visitor entry
  for (let i = 0; busy && i < 40; i++) await new Promise((r) => setTimeout(r, 100))
  try {
    const res = await post<{ ok: boolean; claim?: Claim; keeper?: { id: string; n: string } }>({ op: 'claim', pid, name: myName(), room }).catch(async (err) => {
      // not in the room yet (the first tick hasn't landed): join, then try once more
      if (err instanceof LiveHttpError && err.status === 409) {
        await post({ op: 'tick', pid, name: myName(), n: tickN++, room: { id: room, after: 0 } })
        return post<{ ok: boolean; claim?: Claim; keeper?: { id: string; n: string } }>({ op: 'claim', pid, name: myName(), room })
      }
      throw err
    })
    if (useLive.getState().roomId !== room) return false
    if (res.ok && res.claim) {
      useLive.setState({ claim: res.claim, wantKeeper: true })
      lastRoomAt = 0
      kick(0)
      return true
    }
    useLive.setState({ wantKeeper: false })
    if (res.keeper) notify(`${res.keeper.n} got to the counter first.`)
    return false
  } catch (err) {
    useLive.setState({ wantKeeper: false })
    notify(err instanceof LiveHttpError && err.status === 429 ? 'Too many tries. Wait a moment.' : 'Could not reach the counter. Try again.')
    return false
  } finally {
    useLive.setState({ busyClaim: false })
  }
}

/** Stop running the counter (stay in the place as a visitor). */
export async function releaseCounter() {
  const s = useLive.getState()
  if (!s.roomId) return
  useLive.setState({ claim: null, wantKeeper: false })
  for (let i = 0; busy && i < 40; i++) await new Promise((r) => setTimeout(r, 100))
  await post({ op: 'release', pid, name: myName(), room: s.roomId, claim: s.claim ?? undefined }).catch(() => {})
  lastRoomAt = 0
  kick(0)
}

/** The player typed in the chat box (shows "typing…" to others, keeps polling quick). */
export function typing() {
  typingAt = activityAt = Date.now()
}

export function setAiOnly(on: boolean) {
  store('local')?.setItem('fv.live.aiOnly', on ? '1' : '0')
  const s = useLive.getState()
  if (on && s.roomId) {
    // leave the room but stay in the place
    const room = s.roomId
    if (s.status === 'on' && ENDPOINT) void post({ op: 'leave', pid, room, claim: s.claim ?? undefined }, true).catch(() => {})
    useLive.setState({ aiOnly: true, room: null, msgs: [], claim: null, wantKeeper: false })
    return
  }
  useLive.setState({ aiOnly: on })
  lastRoomAt = 0
  if (!on && s.roomId) kick(0)
}

export function setMuted(id: string, muted: boolean) {
  const cur = useLive.getState().mutes.filter((x) => x !== id)
  const mutes = muted ? [...cur, id].slice(-200) : cur
  store('session')?.setItem('fv.live.mutes', JSON.stringify(mutes))
  useLive.setState({ mutes })
}

export function clearNote() {
  useLive.setState({ note: null })
}
