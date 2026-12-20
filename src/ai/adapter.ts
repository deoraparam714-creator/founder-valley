/**
 * AI adapter — one interface, two providers.
 *
 *  • MockProvider (default): deterministic, hand-written content keyed off game state.
 *  • ProxyProvider: live Gemini, through the game's own server endpoint (/api/ai).
 *    The browser never holds a key. At startup the game asks the endpoint whether
 *    a key is configured there; if not (or there is no server, e.g. a static host),
 *    the game stays scripted.
 *
 * Every live call has a timeout and server-side JSON validation, and on any
 * failure we fall back to the MockProvider for that surface. The demo never
 * breaks because of the model.
 */
import { create } from 'zustand'
import { cardById } from '../game/cards'
import type { Debrief, DecisionCard, Founder, MarketEvent, VCAnswer, VCInterrogation } from '../game/types'
import type { GameContext } from './context'
import { mockChat } from './mock/chat'
import { mockDebrief } from './mock/debrief'
import { mockMarketEvent } from './mock/market'
import { mockVCQuestions, mockVCVerdict, VC_DOWNGRADE_LINES } from './mock/vc'
import { SURFACE_OPTS, validChat, validIdeaCard, type ChatRequest, type Surface } from './prompts'
import { finalizeVerdict, readiness, type FinalVerdict } from './vcRules'

export type AISource = 'mock' | 'gemini' | 'fallback'
export interface AIResult<T> {
  data: T
  source: AISource
  note?: string
}

export interface AIProvider {
  readonly name: string
  marketEvent(ctx: GameContext): Promise<MarketEvent>
  /** Without answers: returns questions (+ opener/options). With answers: returns the full verdict. */
  vcInterrogation(ctx: GameContext, answers?: VCAnswer[]): Promise<VCInterrogation>
  debrief(ctx: GameContext): Promise<Debrief>
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

// ────────────────────────────────────────────────────────────── Mock

export class MockProvider implements AIProvider {
  readonly name = 'Scripted'
  async marketEvent(ctx: GameContext) {
    return mockMarketEvent(ctx)
  }
  async vcInterrogation(ctx: GameContext, answers?: VCAnswer[]) {
    if (!answers) return mockVCQuestions(ctx)
    await sleep(1400) // he thinks about it
    return mockVCVerdict(ctx, answers)
  }
  async debrief(ctx: GameContext) {
    await sleep(1600) // the Professor reads your file
    return mockDebrief(ctx)
  }
  /** A place's scripted keeper. Takes a moment to "type", longer for longer answers. */
  async chat(req: ChatRequest): Promise<{ text: string }> {
    const text = mockChat(req)
    await sleep(650 + Math.min(1500, text.length * 8))
    return { text }
  }
}

// ────────────────────────────────────────────────────────────── Live (via our server)

/** `VITE_AI_ENDPOINT=off` builds a scripted-only game (e.g. the claude.ai artifact). */
const ENDPOINT: string | null = (() => {
  const v = (import.meta.env.VITE_AI_ENDPOINT as string | undefined)?.trim()
  if (v === 'off' || v === 'none') return null
  return v || '/api/ai'
})()

export class AIHttpError extends Error {
  constructor(public status: number) {
    super(`AI endpoint HTTP ${status}`)
    this.name = 'AIHttpError'
  }
}

export class ProxyProvider implements AIProvider {
  readonly name = 'Gemini'
  constructor(private url: string) {}

  async post<T>(surface: Surface, payload: Record<string, unknown>): Promise<T> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), SURFACE_OPTS[surface].timeoutMs + 3000)
    try {
      const res = await fetch(this.url, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ surface, ...payload }),
      })
      if (!res.ok) throw new AIHttpError(res.status)
      const json = await res.json()
      if (!json || typeof json !== 'object' || !('data' in json)) throw new Error('empty answer')
      return json.data as T
    } finally {
      clearTimeout(timer)
    }
  }

  marketEvent(ctx: GameContext) {
    return this.post<MarketEvent>('market', { ctx })
  }
  vcInterrogation(ctx: GameContext, answers?: VCAnswer[]) {
    return answers ? this.post<VCInterrogation>('vcVerdict', { ctx, answers }) : this.post<VCInterrogation>('vcQuestions', { ctx })
  }
  debrief(ctx: GameContext) {
    return this.post<Debrief>('debrief', { ctx })
  }
  /** A place's keeper, in character. The server picks the persona from the place id. */
  async chat(req: ChatRequest): Promise<{ text: string }> {
    const data = await this.post<{ text: string }>('chat', { placeId: req.placeId, messages: req.messages, founder: req.founder, brief: req.brief })
    const v = validChat({ reply: data?.text })
    if (!v) throw new Error('empty reply')
    return v
  }
  /** Rewrites of existing cards for the player's own startup. Effects always come from the local originals. */
  async ideaCards(founder: Founder, cardIds: string[]): Promise<DecisionCard[]> {
    const data = await this.post<{ cards: unknown[] }>('ideaCards', { idea: founder.idea, origin: founder.origin, cardIds })
    const list = Array.isArray(data?.cards) ? data.cards : []
    return cardIds
      .map((id) => validIdeaCard(list.find((c: any) => c?.id === id), cardById(id)))
      .filter((c): c is DecisionCard => !!c)
  }
}

interface AIStatus {
  live: boolean
  model: string | null
  checked: boolean
}
export const useAIStatus = create<AIStatus>(() => ({ live: false, model: null, checked: !ENDPOINT }))

/** Ask our server once whether live AI is switched on. */
async function probe() {
  if (!ENDPOINT || typeof window === 'undefined') return
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), 4000)
  try {
    const res = await fetch(ENDPOINT, { signal: ctrl.signal, headers: { accept: 'application/json' } })
    const ct = res.headers.get('content-type') ?? ''
    if (res.ok && ct.includes('json')) {
      const j = await res.json()
      if (j?.live === true) useAIStatus.setState({ live: true, model: typeof j.model === 'string' ? j.model : null })
    }
  } catch {
    // no server here: stay scripted
  } finally {
    clearTimeout(timer)
    useAIStatus.setState({ checked: true })
  }
}
void probe()

export function useAIMode() {
  const { live, model } = useAIStatus()
  if (!live) return { label: 'Scripted AI', live: false }
  const name = (model ?? 'live').replace(/^google\//, '')
  return { label: /gemini/i.test(name) ? `Gemini · ${name}` : `Live AI · ${name}`, live: true }
}

// ────────────────────────────────────────────────────────────── Facade with fallback

const mock = new MockProvider()
const proxy = ENDPOINT ? new ProxyProvider(ENDPOINT) : null
const live = () => (proxy && useAIStatus.getState().live ? proxy : null)

async function withFallback<T>(surface: string, primary: (() => Promise<T>) | null, fallback: () => Promise<T>): Promise<AIResult<T>> {
  if (!primary) return { data: await fallback(), source: 'mock' }
  try {
    return { data: await primary(), source: 'gemini' }
  } catch (err) {
    const note = err instanceof Error ? (err.name === 'AbortError' ? 'timed out' : err.message) : 'unknown error'
    console.warn(`[ai] ${surface}: live AI failed (${note}) — using scripted fallback`)
    return { data: await fallback(), source: 'fallback', note }
  }
}

export const ai = {
  marketEvent: (ctx: GameContext) => {
    const p = live()
    return withFallback('marketEvent', p ? () => p.marketEvent(ctx) : null, () => mock.marketEvent(ctx))
  },

  vcQuestions: (ctx: GameContext) => {
    const p = live()
    return withFallback('vcQuestions', p ? () => p.vcInterrogation(ctx) : null, () => mock.vcInterrogation(ctx))
  },

  /** Verdict passes through the house rules so the money always follows the numbers. */
  vcVerdict: async (ctx: GameContext, answers: VCAnswer[]): Promise<AIResult<FinalVerdict>> => {
    const p = live()
    const r = await withFallback('vcVerdict', p ? () => p.vcInterrogation(ctx, answers) : null, () => mock.vcInterrogation(ctx, answers))
    const fv = finalizeVerdict(ctx, r.data)
    if (fv.downgradeReason && r.source === 'gemini') fv.reaction += VC_DOWNGRADE_LINES[fv.downgradeReason](ctx)
    return { ...r, data: fv }
  },

  debrief: (ctx: GameContext) => {
    const p = live()
    return withFallback('debrief', p ? () => p.debrief(ctx) : null, () => mock.debrief(ctx))
  },

  /**
   * Talk to a place's AI keeper. Live AI when the server has a key, otherwise (or on any error, timeout
   * or rate limit) the scripted keeper answers, so the counter is never silent.
   */
  chat: (req: ChatRequest) => {
    const p = live()
    return withFallback('chat', p ? () => p.chat(req) : null, () => mock.chat(req))
  },

  /** Your-own-startup cards. Throws when live AI is off or the call fails; the caller keeps the scripted cards. */
  ideaCards: (founder: Founder, cardIds: string[]) => {
    const p = live()
    if (!p || !founder.idea) return Promise.reject(new Error('live AI is off'))
    return p.ideaCards(founder, cardIds)
  },
}

export { readiness }
