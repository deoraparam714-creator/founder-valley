/**
 * The game's AI endpoint. Runs on the server (Vercel Edge Function in production,
 * the Vite dev server locally) so the Gemini key never reaches the browser.
 *
 * Protections, in order:
 *  1. Same-origin only (or AI_ALLOWED_ORIGINS): other websites can't use it from a browser.
 *  2. Small bodies, a fixed list of surfaces, and every prompt is rebuilt here from game
 *     data. The browser never sends prompt text, so the endpoint is useless as a free chatbot.
 *  3. Rate limits per visitor (hashed IP) per minute and per day, plus a global daily cap.
 *     Durable across servers when Upstash Redis is configured; best-effort per server otherwise.
 *  4. A hard cap on output tokens and a timeout on every call.
 * The real spending stop is a quota or budget on the Google side: see README.
 */
import { CARDS } from '../../game/cards'
import { CARDS_CH2 } from '../../game/cards2'
import { PLACE_BY_ID } from '../../game/places'
import { cleanName, cleanText } from '../../live/filter'
import type { GameContext } from '../context'
import {
  CHAT_CHARS,
  CHAT_LINES,
  cleanIdea,
  MAX_IDEA_CARDS,
  RefusedIdea,
  runSurface,
  SURFACES,
  type ChatBrief,
  type ChatLine,
  type ModelCall,
  type Surface,
  type SurfaceRequest,
} from '../prompts'

export type Env = Record<string, string | undefined>

export const DEFAULT_MODEL = 'gemini-2.5-flash'

/**
 * Which service the key belongs to. A Google AI Studio key (AIza…) calls Gemini
 * directly; an OpenRouter key (sk-or-…) calls the same Gemini models through
 * OpenRouter, billed to the OpenRouter credit. Either name works for either key.
 */
export interface Setup {
  kind: 'google' | 'openrouter'
  key: string
  model: string
  /** true when AI_MODEL / GEMINI_MODEL names the model; otherwise the newest Gemini Flash is picked */
  pinned: boolean
}
export function setupFrom(env: Env): Setup | null {
  const key = (env.OPENROUTER_API_KEY || env.GEMINI_API_KEY || '').trim().replace(/^["']|["']$/g, '')
  if (!key) return null
  const kind = env.OPENROUTER_API_KEY || /^sk-or-/i.test(key) ? 'openrouter' : 'google'
  const pinned = !!(env.AI_MODEL || env.GEMINI_MODEL)?.trim()
  let model = (env.AI_MODEL || env.GEMINI_MODEL || DEFAULT_MODEL).trim()
  if (kind === 'openrouter' && !model.includes('/')) model = `google/${model}`
  if (kind === 'google') model = model.replace(/^google\//, '')
  return { kind, key, model, pinned }
}
const googleBase = (env: Env) => (env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, '')
const routerBase = (env: Env) => (env.OPENROUTER_BASE_URL || 'https://openrouter.ai').replace(/\/$/, '')
const MAX_BODY = 96_000
const CARD_IDS = new Set([...CARDS, ...CARDS_CH2].map((c) => c.id))

const num = (v: string | undefined, d: number) => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : d
}

function reply(status: number, body: unknown, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  })
}

// ────────────────────────────────────────────────────────────── Gemini

/** Gemini's own error code (e.g. 404 NOT_FOUND). Safe to show: it never contains the key. */
export class GeminiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(`Gemini HTTP ${status} ${code}`)
    this.name = 'GeminiError'
  }
}

async function errorStatus(res: Response): Promise<string> {
  try {
    const j: any = await res.json()
    const s = String(j?.error?.status ?? '')
    if (/^[A-Z_]{3,40}$/.test(s)) return s
    // OpenRouter explains in words ("No endpoints found…"). Keep it short and plain; drop anything key-like.
    const m = String(j?.error?.message ?? '')
      .replace(/(sk-or-|AIza)[\w-]+/g, '[key]')
      .replace(/[^\w\s.,:;()'\/-]/g, '')
      .slice(0, 180)
    return m.trim()
  } catch {
    return ''
  }
}

type Problem = 'key' | 'model' | 'credit'
interface Verdict {
  ok: boolean
  reason?: Problem
  /** the model calls will use */
  model: string
}
let verified: (Verdict & { at: number }) | null = null

/**
 * Newest plain Gemini Flash in a model list ("gemini-3-flash" beats "gemini-2.5-flash";
 * a stable release beats a preview of the same version; no lite, image or audio variants).
 */
export function newestFlash(ids: string[], prefix: string): string | null {
  const re = new RegExp(`^${prefix.replace('/', '\\/')}gemini-(\\d+(?:\\.\\d+)?)-flash(-preview(?:-[\\w-]+)?)?$`)
  const found = ids
    .map((id) => ({ id, m: re.exec(id) }))
    .filter((x): x is { id: string; m: RegExpExecArray } => !!x.m)
    .map((x) => ({ id: x.id, v: Number(x.m[1]), preview: !!x.m[2] }))
    .sort((a, b) => b.v - a.v || Number(a.preview) - Number(b.preview) || a.id.length - b.id.length)
  return found[0]?.id ?? null
}

/** Ids of the models the service offers (Google: those this key can call). */
async function modelIds(env: Env, s: Setup): Promise<{ ok: boolean; status?: number; ids: string[]; pricing?: Record<string, unknown> }> {
  if (s.kind === 'openrouter') {
    const res = await fetch(`${routerBase(env)}/api/v1/models`)
    if (!res.ok) return { ok: false, status: res.status, ids: [] }
    const j: any = await res.json()
    const gem = (j?.data ?? []).filter((m: any) => String(m?.id ?? '').startsWith('google/gemini'))
    const pricing = Object.fromEntries(gem.map((m: any) => [String(m.id), { prompt: m?.pricing?.prompt, completion: m?.pricing?.completion }]))
    return { ok: true, ids: gem.map((m: any) => String(m.id)), pricing }
  }
  const r = await listModels(env, s)
  return { ok: r.ok, status: r.status, ids: r.models ?? [] }
}

/**
 * Does the service accept this key, have credit, and offer a model? Picks the model
 * calls will use. All checks are free. Cached per server for 10 minutes (2 after a failure).
 */
async function verifySetup(env: Env, s: Setup): Promise<Verdict> {
  const now = Date.now()
  if (verified && now - verified.at < (verified.ok ? 600_000 : 120_000)) return verified
  const done = (v: Verdict) => ((verified = { ...v, at: now }), v)
  try {
    if (s.kind === 'openrouter') {
      const k = await fetch(`${routerBase(env)}/api/v1/key`, { headers: { authorization: `Bearer ${s.key}` } })
      if (k.status === 401 || k.status === 403) return done({ ok: false, reason: 'key', model: s.model })
      if (k.ok) {
        const left = (await k.json())?.data?.limit_remaining
        if (typeof left === 'number' && left <= 0) return done({ ok: false, reason: 'credit', model: s.model })
      }
    }
    const list = await modelIds(env, s)
    if (!list.ok) {
      if (s.kind === 'google' && list.status && list.status < 500 && list.status !== 429) return done({ ok: false, reason: 'key', model: s.model })
      return { ok: true, model: s.model } // can't tell right now: let the game try, it falls back per call anyway
    }
    if (list.ids.includes(s.model)) return done({ ok: true, model: s.model })
    if (s.pinned) return done({ ok: false, reason: 'model', model: s.model })
    const pick = newestFlash(list.ids, s.kind === 'openrouter' ? 'google/' : '')
    return done(pick ? { ok: true, model: pick } : { ok: false, reason: 'model', model: s.model })
  } catch {
    return { ok: true, model: s.model }
  }
}

/** Google only: models this key can call that can generate text, for the setup check. */
async function listModels(env: Env, s: Setup): Promise<{ ok: boolean; status?: number; code?: string; models?: string[] }> {
  const res = await fetch(`${googleBase(env)}/v1beta/models?pageSize=200`, { headers: { 'x-goog-api-key': s.key } })
  if (!res.ok) return { ok: false, status: res.status, code: await errorStatus(res) }
  const j: any = await res.json()
  const models = (j?.models ?? [])
    .filter((m: any) => (m?.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m: any) => String(m.name ?? '').replace(/^models\//, ''))
    .filter((n: string) => /^gemini-[\w.-]+$/.test(n))
    .slice(0, 60)
  return { ok: true, models }
}

const parseJSON = (text: string) => JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))

/** The model call for whichever service the key belongs to. */
export function modelCall(env: Env, s: Setup, model: string = s.model): ModelCall {
  return async (system, user, opts) => {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs)
    try {
      if (s.kind === 'openrouter') {
        const body: Record<string, unknown> = {
          model,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
          temperature: opts.temperature,
          max_tokens: opts.maxOutputTokens,
          response_format: { type: 'json_object' },
        }
        // Fast, and as few hidden thinking tokens to pay for as the model allows.
        body.reasoning = /2\.5-flash/.test(model) ? { max_tokens: 0 } : { effort: 'low', exclude: true }
        const res = await fetch(`${routerBase(env)}/api/v1/chat/completions`, {
          method: 'POST',
          signal: ctrl.signal,
          headers: { 'content-type': 'application/json', authorization: `Bearer ${s.key}`, 'x-title': 'Founder Valley' },
          body: JSON.stringify(body),
        })
        if (!res.ok) throw new GeminiError(res.status, await errorStatus(res))
        const json: any = await res.json()
        if (json?.error) throw new GeminiError(Number(json.error.code) || 502, '')
        const text: string | undefined = json?.choices?.[0]?.message?.content
        if (!text) throw new Error(`OpenRouter returned no text (${json?.choices?.[0]?.finish_reason ?? 'unknown'})`)
        return parseJSON(text)
      }
      const generationConfig: Record<string, unknown> = {
        responseMimeType: 'application/json',
        temperature: opts.temperature,
        maxOutputTokens: opts.maxOutputTokens,
      }
      // Fast, and as few hidden thinking tokens to pay for as the model allows.
      if (/2\.5-flash/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 }
      else if (/gemini-[3-9]/.test(model)) generationConfig.thinkingConfig = { thinkingLevel: 'low' }
      const res = await fetch(`${googleBase(env)}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': s.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig,
        }),
      })
      if (!res.ok) throw new GeminiError(res.status, await errorStatus(res))
      const json: any = await res.json()
      const text: string | undefined = json?.candidates?.[0]?.content?.parts?.map((p: any) => p?.text ?? '').join('')
      if (!text) throw new Error(`Gemini returned no text (${json?.candidates?.[0]?.finishReason ?? json?.promptFeedback?.blockReason ?? 'unknown'})`)
      return parseJSON(text)
    } finally {
      clearTimeout(timer)
    }
  }
}

// ────────────────────────────────────────────────────────────── limits

const mem = new Map<string, number>()
let memDay = ''

/** Count one hit against several keys; true when every key is still within its limit. */
async function withinLimits(env: Env, hits: { key: string; limit: number; ttl: number }[]): Promise<boolean> {
  // Upstash's own names, or the names Vercel's Upstash integration sets.
  const url = (env.UPSTASH_REDIS_REST_URL || env.KV_REST_API_URL)?.replace(/\/$/, '')
  const token = env.UPSTASH_REDIS_REST_TOKEN || env.KV_REST_API_TOKEN
  if (url && token) {
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(hits.flatMap((h) => [['INCR', h.key], ['EXPIRE', h.key, String(h.ttl)]])),
    })
    if (!res.ok) throw new Error(`limits store HTTP ${res.status}`)
    const out: { result?: unknown }[] = await res.json()
    return hits.every((h, i) => Number(out[i * 2]?.result) <= h.limit)
  }
  // Best effort without a shared store: counts live in this server instance only.
  const today = new Date().toISOString().slice(0, 10)
  if (today !== memDay) {
    mem.clear()
    memDay = today
  }
  let ok = true
  for (const h of hits) {
    const n = (mem.get(h.key) ?? 0) + 1
    mem.set(h.key, n)
    if (n > h.limit) ok = false
  }
  return ok
}

async function visitorId(req: Request, env: Env) {
  const ip = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'unknown'
  const data = new TextEncoder().encode(`${env.AI_SALT ?? 'founder-valley'}:${ip}`)
  const hash = await crypto.subtle.digest('SHA-256', data)
  return [...new Uint8Array(hash).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function sameSite(req: Request, env: Env) {
  const origin = req.headers.get('origin')
  if (!origin) return false
  const allowed = (env.AI_ALLOWED_ORIGINS ?? '')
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

// ────────────────────────────────────────────────────────────── request shape

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')

function cleanCtx(raw: any): GameContext | null {
  if (!raw || typeof raw !== 'object') return null
  const { stats, startStats, founder, log } = raw
  if (!stats || typeof stats !== 'object' || !startStats || typeof startStats !== 'object') return null
  if (!founder || typeof founder !== 'object' || !Array.isArray(log)) return null
  return {
    ...raw,
    founder: {
      name: str(founder.name, 24) || 'Founder',
      origin: founder.origin === 'techy' ? 'techy' : 'student',
      idea: founder.idea ? cleanIdea(str(founder.idea, 400)) : undefined,
    },
    log: log.slice(-60),
    usedEvents: Array.isArray(raw.usedEvents) ? raw.usedEvents.slice(-20).map((e: unknown) => str(e, 100)) : [],
    vcHistory: Array.isArray(raw.vcHistory) ? raw.vcHistory.slice(-6) : [],
    vcAnswers: Array.isArray(raw.vcAnswers) ? raw.vcAnswers.slice(0, 3) : [],
  }
}

function cleanAnswers(raw: unknown) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 3) return null
  const out = raw.map((a: any) => ({
    question: str(a?.question, 500),
    answer: str(a?.answer, 600),
    tone: ['data', 'vision', 'deflect', 'free'].includes(a?.tone) ? a.tone : 'free',
    score: Number.isFinite(Number(a?.score)) ? Number(a.score) : 0,
  }))
  return out.every((a) => a.question && a.answer) ? out : null
}

const fin = (v: unknown, lo: number, hi: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : undefined)

function cleanBrief(raw: any): ChatBrief {
  if (!raw || typeof raw !== 'object') return {}
  const time = ['morning', 'day', 'evening', 'night'].includes(raw.time) ? raw.time : undefined
  const idea = typeof raw.idea === 'string' ? cleanText(cleanIdea(str(raw.idea, 400)), 160) : ''
  // runway may be Infinity (profitable): JSON turns it into null
  const runway = raw.runway === null || raw.runway === Infinity ? Infinity : fin(raw.runway, 0, 240)
  return { day: fin(raw.day, 1, 999), time, cash: fin(raw.cash, -1e5, 1e6), mrr: fin(raw.mrr, 0, 1e5), runway, users: fin(raw.users, 0, 1e8), idea: idea || undefined }
}

/** The chat surface: a known place, a short conversation ending with the player, nothing else. */
function parseChat(body: any): SurfaceRequest | null {
  const placeId = str(body.placeId, 40)
  if (!PLACE_BY_ID[placeId]) return null
  const raw: unknown = body.messages
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > CHAT_LINES) return null
  const messages: ChatLine[] = []
  for (const m of raw) {
    const from = m?.from === 'me' ? 'me' : m?.from === 'keeper' ? 'keeper' : null
    const text = cleanText(str(m?.text, CHAT_CHARS * 2), CHAT_CHARS)
    if (!from || !text) return null
    messages.push({ from, text })
  }
  if (messages[messages.length - 1].from !== 'me') return null
  const f = body.founder && typeof body.founder === 'object' ? body.founder : {}
  return {
    surface: 'chat',
    placeId,
    messages,
    founder: { name: cleanName(f.name), mode: f.mode === 'learn' ? 'learn' : 'story', origin: f.origin === 'techy' ? 'techy' : 'student' },
    brief: cleanBrief(body.brief),
  }
}

function parseRequest(body: any): SurfaceRequest | null {
  const surface = body?.surface as Surface
  if (!SURFACES.includes(surface)) return null
  if (surface === 'chat') return parseChat(body)
  if (surface === 'ideaCards') {
    const idea = cleanIdea(str(body.idea, 400))
    const ids: unknown = body.cardIds
    if (idea.length < 3 || !Array.isArray(ids) || ids.length < 1 || ids.length > MAX_IDEA_CARDS) return null
    if (!ids.every((id) => typeof id === 'string' && CARD_IDS.has(id))) return null
    return { surface, idea, origin: body.origin === 'techy' ? 'techy' : 'student', cardIds: [...new Set(ids as string[])] }
  }
  const ctx = cleanCtx(body.ctx)
  if (!ctx) return null
  if (surface === 'vcVerdict') {
    const answers = cleanAnswers(body.answers)
    return answers ? { surface, ctx, answers } : null
  }
  return { surface, ctx }
}

// ────────────────────────────────────────────────────────────── handler

export async function handleAI(req: Request, env: Env): Promise<Response> {
  const setup = setupFrom(env)
  const live = !!setup

  // The game asks once at startup whether live AI is switched on.
  if (req.method === 'GET') {
    if (!setup) return reply(200, { live: false, model: null })
    const via = setup.kind
    // Setup check: /api/ai?check=1 re-checks the key now and lists the Gemini models on offer (rate-limited, costs nothing).
    if (new URL(req.url).searchParams.has('check')) {
      const who = await visitorId(req, env)
      const ok = await withinLimits(env, [{ key: `fv:check:${who}:${new Date().toISOString().slice(0, 16)}`, limit: 5, ttl: 120 }]).catch(() => false)
      if (!ok) return reply(429, { error: 'rate limited' })
      verified = null
      try {
        const v = await verifySetup(env, setup)
        const list = await modelIds(env, setup)
        // USD per token for the model in use (OpenRouter publishes it), to estimate cost per playthrough
        const price = list.pricing?.[v.model]
        return reply(200, { live: v.ok, model: v.model, via, check: { ok: v.ok, problem: v.reason, price, gemini: list.ids.slice(0, 40) } })
      } catch {
        return reply(200, { live, model: setup.model, via, check: { ok: false } })
      }
    }
    const v = await verifySetup(env, setup)
    const model = v.model
    const service = setup.kind === 'openrouter' ? 'OpenRouter' : 'Google'
    const problem =
      v.reason === 'key' ? `${service} rejected the key` : v.reason === 'credit' ? 'the OpenRouter key has no credit left' : v.reason === 'model' ? `model ${model} is not available` : undefined
    return reply(200, { live: v.ok, model, via, ...(problem ? { problem } : {}) })
  }
  if (req.method !== 'POST') return reply(405, { error: 'method' }, { allow: 'GET, POST' })
  if (!sameSite(req, env)) return reply(403, { error: 'origin' })
  if (!live) return reply(503, { error: 'not configured' })

  const len = Number(req.headers.get('content-length') ?? 0)
  if (len > MAX_BODY) return reply(413, { error: 'too large' })
  const text = await req.text()
  if (text.length > MAX_BODY) return reply(413, { error: 'too large' })
  let body: unknown
  try {
    // JSON turns an infinite runway (default alive) into null; turn it back.
    body = JSON.parse(text, (k, v) => (k === 'runway' && v === null ? Infinity : v))
  } catch {
    return reply(400, { error: 'bad json' })
  }
  const request = parseRequest(body)
  if (!request) return reply(400, { error: 'bad request' })

  const who = await visitorId(req, env)
  const now = new Date()
  const day = now.toISOString().slice(0, 10)
  const minute = now.toISOString().slice(0, 16)
  try {
    const hits = [
      { key: `fv:ip:${who}:${minute}`, limit: num(env.AI_IP_PER_MINUTE, 30), ttl: 120 },
      { key: `fv:ip:${who}:${day}`, limit: num(env.AI_IP_PER_DAY, 600), ttl: 90_000 },
      { key: `fv:all:${day}`, limit: num(env.AI_DAILY_CAP, 6000), ttl: 90_000 },
    ]
    // Keeper chat is the one open-ended surface: its own, tighter caps per visitor.
    if (request.surface === 'chat') {
      hits.push(
        { key: `fv:chat:${who}:${minute}`, limit: num(env.AI_CHAT_PER_MINUTE, 15), ttl: 120 },
        { key: `fv:chat:${who}:${day}`, limit: num(env.AI_CHAT_PER_DAY, 300), ttl: 90_000 },
      )
    }
    const ok = await withinLimits(env, hits)
    if (!ok) return reply(429, { error: 'rate limited' }, { 'retry-after': '60' })
  } catch (err) {
    console.warn('[ai] limits store failed, refusing:', err instanceof Error ? err.message : err)
    return reply(503, { error: 'limits unavailable' })
  }

  try {
    const v = await verifySetup(env, setup!)
    if (!v.ok) return reply(503, { error: 'not available', detail: v.reason })
    const data = await runSurface(request, modelCall(env, setup!, v.model))
    return reply(200, { data })
  } catch (err) {
    if (err instanceof RefusedIdea) return reply(422, { error: 'refused' })
    const timedOut = err instanceof Error && err.name === 'AbortError'
    console.warn(`[ai] ${request.surface} failed:`, timedOut ? 'timeout' : err instanceof Error ? err.message : err)
    const detail = err instanceof GeminiError ? `gemini ${err.status}${err.code ? ' ' + err.code : ''}` : undefined
    return reply(timedOut ? 504 : 502, { error: timedOut ? 'timeout' : 'upstream', ...(detail ? { detail } : {}) })
  }
}
