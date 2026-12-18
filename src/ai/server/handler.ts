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
import type { GameContext } from '../context'
import { cleanIdea, MAX_IDEA_CARDS, RefusedIdea, runSurface, SURFACES, type ModelCall, type Surface, type SurfaceRequest } from '../prompts'

export type Env = Record<string, string | undefined>

export const DEFAULT_MODEL = 'gemini-2.5-flash'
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
    return /^[A-Z_]{3,40}$/.test(s) ? s : ''
  } catch {
    return ''
  }
}

/** Models this key can call that can generate text, for the setup check. */
async function listModels(env: Env): Promise<{ ok: boolean; status?: number; code?: string; models?: string[] }> {
  const base = (env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, '')
  const res = await fetch(`${base}/v1beta/models?pageSize=200`, { headers: { 'x-goog-api-key': env.GEMINI_API_KEY!.trim() } })
  if (!res.ok) return { ok: false, status: res.status, code: await errorStatus(res) }
  const j: any = await res.json()
  const models = (j?.models ?? [])
    .filter((m: any) => (m?.supportedGenerationMethods ?? []).includes('generateContent'))
    .map((m: any) => String(m.name ?? '').replace(/^models\//, ''))
    .filter((n: string) => /^gemini-[\w.-]+$/.test(n))
    .slice(0, 60)
  return { ok: true, models }
}

export function geminiCall(env: Env): ModelCall {
  const key = env.GEMINI_API_KEY!.trim()
  const model = (env.GEMINI_MODEL || DEFAULT_MODEL).trim()
  const base = (env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com').replace(/\/$/, '')
  return async (system, user, opts) => {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs)
    try {
      const generationConfig: Record<string, unknown> = {
        responseMimeType: 'application/json',
        temperature: opts.temperature,
        maxOutputTokens: opts.maxOutputTokens,
      }
      if (/2\.5-flash/.test(model)) generationConfig.thinkingConfig = { thinkingBudget: 0 } // fast, and no hidden thinking tokens to pay for
      const res = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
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
      return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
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

function parseRequest(body: any): SurfaceRequest | null {
  const surface = body?.surface as Surface
  if (!SURFACES.includes(surface)) return null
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
  const live = !!env.GEMINI_API_KEY?.trim()

  // The game asks once at startup whether live AI is switched on.
  if (req.method === 'GET') {
    const model = live ? (env.GEMINI_MODEL || DEFAULT_MODEL).trim() : null
    // Setup check: /api/ai?check=1 asks Google which models this key can use (rate-limited, costs nothing).
    if (live && new URL(req.url).searchParams.has('check')) {
      const who = await visitorId(req, env)
      const ok = await withinLimits(env, [{ key: `fv:check:${who}:${new Date().toISOString().slice(0, 16)}`, limit: 5, ttl: 120 }]).catch(() => false)
      if (!ok) return reply(429, { error: 'rate limited' })
      try {
        return reply(200, { live, model, check: await listModels(env) })
      } catch {
        return reply(200, { live, model, check: { ok: false } })
      }
    }
    return reply(200, { live, model })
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
    const ok = await withinLimits(env, [
      { key: `fv:ip:${who}:${minute}`, limit: num(env.AI_IP_PER_MINUTE, 30), ttl: 120 },
      { key: `fv:ip:${who}:${day}`, limit: num(env.AI_IP_PER_DAY, 600), ttl: 90_000 },
      { key: `fv:all:${day}`, limit: num(env.AI_DAILY_CAP, 6000), ttl: 90_000 },
    ])
    if (!ok) return reply(429, { error: 'rate limited' }, { 'retry-after': '60' })
  } catch (err) {
    console.warn('[ai] limits store failed, refusing:', err instanceof Error ? err.message : err)
    return reply(503, { error: 'limits unavailable' })
  }

  try {
    const data = await runSurface(request, geminiCall(env))
    return reply(200, { data })
  } catch (err) {
    if (err instanceof RefusedIdea) return reply(422, { error: 'refused' })
    const timedOut = err instanceof Error && err.name === 'AbortError'
    console.warn(`[ai] ${request.surface} failed:`, timedOut ? 'timeout' : err instanceof Error ? err.message : err)
    const detail = err instanceof GeminiError ? `gemini ${err.status}${err.code ? ' ' + err.code : ''}` : undefined
    return reply(timedOut ? 504 : 502, { error: timedOut ? 'timeout' : 'upstream', ...(detail ? { detail } : {}) })
  }
}
