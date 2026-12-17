/**
 * AI adapter — one interface, two providers.
 *
 *  • MockProvider (default): deterministic, hand-written content keyed off game state.
 *  • GeminiProvider: used when VITE_GEMINI_KEY is set in .env.local.
 *
 * Every Gemini call is wrapped: 8s timeout, strict JSON validation, and on any
 * failure we fall back to the MockProvider for that surface. The demo never
 * breaks because of the model.
 */
import type { Debrief, MarketEvent, Resources, Tone, VCAnswer, VCAnswerOption, VCInterrogation } from '../game/types'
import { promptSnapshot, type GameContext } from './context'
import { millions, money } from '../game/format'
import { mockDebrief, PROFESSOR } from './mock/debrief'
import { mockMarketEvent } from './mock/market'
import { mockVCQuestions, mockVCVerdict, VC_DOWNGRADE_LINES, VC_FIRM, VC_NAME } from './mock/vc'
import { finalizeVerdict, houseVerdict, readiness, type FinalVerdict } from './vcRules'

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
}

// ────────────────────────────────────────────────────────────── Gemini

const VISIBLE: (keyof Resources)[] = ['runway', 'cash', 'users', 'mrr', 'product', 'brand', 'morale', 'valuation']
const TONES: Tone[] = ['data', 'vision', 'deflect']

function isStr(v: unknown, min = 1): v is string {
  return typeof v === 'string' && v.trim().length >= min
}

function validMarket(v: any): MarketEvent | null {
  if (!v || !isStr(v.headline) || !isStr(v.body, 20) || typeof v.resourceDelta !== 'object' || !v.resourceDelta) return null
  const bounds: Partial<Record<keyof Resources, number>> = { cash: 40, users: 1500, mrr: 3, product: 12, brand: 12, morale: 12, valuation: 0.6 }
  const delta: Partial<Resources> = {}
  for (const [k, raw] of Object.entries(v.resourceDelta)) {
    if (!VISIBLE.includes(k as keyof Resources) || k === 'runway') continue
    const n = Number(raw)
    if (!Number.isFinite(n)) continue
    const b = bounds[k as keyof Resources]!
    delta[k as keyof Resources] = Math.max(-b, Math.min(b, n))
  }
  if (!Object.keys(delta).length) return null
  return { headline: v.headline.trim().slice(0, 80), body: v.body.trim().slice(0, 420), resourceDelta: delta }
}

function validQuestions(v: any): VCInterrogation | null {
  if (!v || !Array.isArray(v.questions) || v.questions.length < 2) return null
  const questions = v.questions.filter((q: unknown) => isStr(q, 15)).slice(0, 3) as string[]
  if (questions.length < 2) return null
  let options: VCAnswerOption[][] | undefined
  if (Array.isArray(v.options) && v.options.length >= questions.length) {
    options = v.options.slice(0, questions.length).map((row: any) =>
      Array.isArray(row)
        ? row.filter((o: any) => o && isStr(o.text, 8) && TONES.includes(o.tone)).slice(0, 3).map((o: any) => ({ text: String(o.text).trim(), tone: o.tone as Tone }))
        : [],
    )
    if (options!.some((row) => row.length < 2)) options = undefined
  }
  if (!options) return null // we need answer choices for the UI; fall back rather than guess
  return { questions, options, opener: isStr(v.opener) ? v.opener : undefined, reaction: '', outcome: 'maybe', valuationDelta: 0 }
}

function validVerdict(v: any, questions: string[]): VCInterrogation | null {
  if (!v || !isStr(v.reaction, 40) || !['fund', 'pass', 'maybe'].includes(v.outcome)) return null
  const vd = Number(v.valuationDelta)
  if (!Number.isFinite(vd)) return null
  return { questions, reaction: v.reaction.trim(), outcome: v.outcome, valuationDelta: Math.max(-1, Math.min(1, vd)) }
}

function validDebrief(v: any): Debrief | null {
  if (!v || !isStr(v.grade) || v.grade.length > 3 || !Array.isArray(v.strengths) || !Array.isArray(v.mistakes) || !isStr(v.closingLine, 20)) return null
  const mistakes = v.mistakes
    .filter((m: any) => m && isStr(m.decision, 8) && isStr(m.concept, 3) && isStr(m.explanation, 60))
    .slice(0, 3)
  if (mistakes.length < 2) return null
  const strengths = v.strengths.filter((s: unknown) => isStr(s, 20)).slice(0, 3)
  if (!strengths.length) return null
  return { grade: v.grade.trim(), strengths, mistakes, closingLine: v.closingLine.trim() }
}

const STYLE = `You are writing for "Founder Valley", a founder-life simulation game set in Bengaluru, India. The player is an Indian engineering student or first-time founder building a startup in Koramangala. Make everything familiar to them: Indian startup life, rupees, UPI, WhatsApp, Tier-2 users, placements and parents, GST, ESOPs. Do not name real companies, funds, colleges, media outlets or people.
Money units in the data: every field ending in K (cashK, monthlyBurnK, mrrK, cumulativeNetBurnK, and similar) is in units of ₹10,000, so 70 means ₹7 lakh, 800 means ₹80 lakh, 1.5 means ₹15,000. Every field ending in M (impliedValuationM, lastPricedPostMoneyM, startingValuationM) is in ₹ crore, so 3.2 means ₹3.2 crore. In prose, always write amounts in rupees using lakh and crore, for example ₹7 lakh, ₹80K, ₹3.2 crore. Never use dollars.
Always reference the player's actual numbers. Never invent decisions that are not in the log. Plain, sharp, specific language that sounds natural when read aloud: short spoken sentences, no emojis, no markdown, no slashes or arrows. Respond with JSON only.`

export class GeminiProvider implements AIProvider {
  readonly name = 'Gemini'
  constructor(
    private key: string,
    private model: string,
  ) {}

  /**
   * ⚠️ PROTOTYPE ONLY: this calls Gemini directly from the browser, so the API
   * key ships in the client bundle. Before production, move this call behind a
   * server endpoint (or edge function) that holds the key and rate-limits.
   */
  private async call(system: string, user: string): Promise<unknown> {
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 8000)
    try {
      const generationConfig: Record<string, unknown> = { responseMimeType: 'application/json', temperature: 0.85 }
      if (/2\.5-flash/.test(this.model)) generationConfig.thinkingConfig = { thinkingBudget: 0 } // keep dialogue snappy
      const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`, {
        method: 'POST',
        signal: ctrl.signal,
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': this.key },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: `${STYLE}\n\n${system}` }] },
          contents: [{ role: 'user', parts: [{ text: user }] }],
          generationConfig,
        }),
      })
      if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`)
      const json = await res.json()
      const text: string | undefined = json?.candidates?.[0]?.content?.parts?.map((p: any) => p.text ?? '').join('')
      if (!text) throw new Error('Gemini returned no text')
      return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, ''))
    } finally {
      clearTimeout(timer)
    }
  }

  async marketEvent(ctx: GameContext) {
    const raw = await this.call(
      `Generate one realistic piece of Indian startup ecosystem news, as it would hit a young Bengaluru startup this month. Examples of the flavour: a funding winter, a big consumer giant entering the category, a UPI or RBI payments rule change, a monsoon outage, a viral LinkedIn post, a government startup scheme, mass layoffs flooding the talent market. It can be good or bad news. Make it consequential for THIS company's situation.
Return exactly: {"headline": string (max 8 words, title case, no ending punctuation), "body": string (2 spoken sentences, cite at least one of the player's numbers in rupees), "resourceDelta": object with 1-3 keys from [cash, users, mrr, product, brand, morale, valuation] with signed numbers. Scale: cash in units of ₹10,000 (±5..30), users (±50..1200), mrr in units of ₹10,000 (±0.3..2), product, brand and morale (±3..10), valuation in ₹ crore (±0.1..0.5)}.
Do not repeat these headlines: ${JSON.stringify(ctx.usedEvents)}`,
      JSON.stringify(promptSnapshot(ctx)),
    )
    const v = validMarket(raw)
    if (!v) throw new Error('invalid market JSON')
    return v
  }

  async vcInterrogation(ctx: GameContext, answers?: VCAnswer[]) {
    const snap = promptSnapshot(ctx)
    if (!answers) {
      const raw = await this.call(
        `You are ${VC_NAME}, a man, Partner at ${VC_FIRM}, a respected seed fund on the ninth floor of a glass tower off MG Road in Bengaluru. You have backed 30 founders and said no to 3,000. You are sharp, numbers-first, polite but unsentimental. A young Indian founder is pitching you.
Write an opener (one or two sentences of stage direction plus speech, third person with he and his for your actions, quoted speech) and exactly 3 pointed questions about the WEAKEST parts of their current numbers. Each question MUST quote at least one real number from the data in rupees (burn, MRR, runway, users, equity, burn multiple, last priced round). Keep each question to one or two short sentences, because it is read aloud. Where it fits, ask the questions an Indian seed VC really asks: will Indians actually pay and at what price in rupees, UPI autopay retention, Tier-2 users, GST and compliance, co-founder ESOP vesting, a competitor that raised ₹100 crore, why a big company won't copy them, Instagram ads versus WhatsApp referrals, and for a student founder, placement offer versus dropping out and what their parents think. Make the founder slightly nervous.
For each question, write 3 possible founder answers in first person (1-2 sentences each), one of each tone: "data" (honest, specific, admits weakness, has a plan with numbers), "vision" (big-picture optimism, light on specifics), "deflect" (evasive or cliché). Do not label them in the text; make each plausible.
Return exactly: {"opener": string, "questions": [string, string, string], "options": [[{"text": string, "tone": "data"|"vision"|"deflect"} x3] x3]}`,
        JSON.stringify(snap),
      )
      const v = validQuestions(raw)
      if (!v) throw new Error('invalid VC questions JSON')
      return v
    }
    const house = houseVerdict(ctx, answers)
    const raw = await this.call(
      `You are ${VC_NAME}, Partner at ${VC_FIRM}, a seed fund in Bengaluru. You just heard the young founder's answers. Decide and react in 3-5 short spoken sentences of direct speech: name the best and worst answer specifically, cite their real numbers in rupees, and state your decision. Be the kind of investor who tells founders the truth.
Fund house guidance (strongly prefer to follow): readiness score ${house.r.base}, answer score ${house.ans}, suggested outcome "${house.outcome}", suggested valuationDelta ${house.valuationDelta}. Flags: ${house.r.notes.join(', ') || 'none'}.
Return exactly: {"reaction": string, "outcome": "fund"|"pass"|"maybe", "valuationDelta": number between -1 and 1 (in ₹ crore, adjustment to the implied valuation of ₹${ctx.stats.valuation} crore)}`,
      JSON.stringify({ ...snap, meeting: answers.map((a) => ({ question: a.question, answer: a.answer })) }),
    )
    const v = validVerdict(raw, answers.map((a) => a.question))
    if (!v) throw new Error('invalid VC verdict JSON')
    return v
  }

  async debrief(ctx: GameContext) {
    const raw = await this.call(
      `You are ${PROFESSOR}, professor of entrepreneurship at Bengaluru Venture Lab and a former founder who built and sold a SaaS company. You are warm, direct and a little dryly funny, and you have watched a thousand Indian startups die. You are reviewing this young founder's run like a sharp mentor, speaking to them in second person, not writing a generic summary. A light Indian-English touch is fine, but sparingly.
Name 2-3 REAL startup concepts (e.g. dilution math, burn multiple (David Sacks), product-market fit vs false PMF / vanity metrics, premature scaling (Startup Genome), default alive vs default dead (Paul Graham), down-round trap, vesting/dead equity, leaky bucket, services trap) and tie each one to a SPECIFIC decision in their log with their actual numbers in rupees. Explain each concept in plain spoken language in 3-4 sentences, with Indian examples where natural. Only cite facts that are in the data.
Grade with a letter (A, A−, B+, B, B−, C+, C, C−, D, F) — be honest; funded runs with mistakes are not automatic As.
Run outcome: ${ctx.endReason}. ${ctx.terms ? `Closed a raise of ${money(ctx.terms.raise)} at ${millions(ctx.terms.preMoney)} pre-money.` : ''}
Return exactly: {"grade": string, "strengths": [2-3 strings, each citing a specific decision], "mistakes": [{"decision": string (what they did, with month and numbers), "concept": string (the concept name), "explanation": string}], "closingLine": string (one memorable sentence of advice)}`,
      JSON.stringify({ ...promptSnapshot(ctx), vcAnswers: ctx.vcAnswers.map((a) => ({ q: a.question, a: a.answer })) }),
    )
    const v = validDebrief(raw)
    if (!v) throw new Error('invalid debrief JSON')
    return v
  }
}

// ────────────────────────────────────────────────────────────── Facade with fallback

const KEY = (import.meta.env.VITE_GEMINI_KEY as string | undefined)?.trim()
const MODEL = ((import.meta.env.VITE_GEMINI_MODEL as string | undefined)?.trim() || 'gemini-2.5-flash')

const mock = new MockProvider()
const live: AIProvider | null = KEY ? new GeminiProvider(KEY, MODEL) : null

export const aiMode = live ? { label: `Gemini · ${MODEL}`, live: true } : { label: 'Scripted AI', live: false }

async function withFallback<T>(surface: string, primary: (() => Promise<T>) | null, fallback: () => Promise<T>): Promise<AIResult<T>> {
  if (!primary) return { data: await fallback(), source: 'mock' }
  try {
    return { data: await primary(), source: 'gemini' }
  } catch (err) {
    const note = err instanceof Error ? (err.name === 'AbortError' ? 'timed out after 8s' : err.message) : 'unknown error'
    console.warn(`[ai] ${surface}: Gemini failed (${note}) — using scripted fallback`)
    return { data: await fallback(), source: 'fallback', note }
  }
}

export const ai = {
  marketEvent: (ctx: GameContext) =>
    withFallback('marketEvent', live ? () => live.marketEvent(ctx) : null, () => mock.marketEvent(ctx)),

  vcQuestions: (ctx: GameContext) =>
    withFallback('vcQuestions', live ? () => live.vcInterrogation(ctx) : null, () => mock.vcInterrogation(ctx)),

  /** Verdict passes through the house rules so the money always follows the numbers. */
  vcVerdict: async (ctx: GameContext, answers: VCAnswer[]): Promise<AIResult<FinalVerdict>> => {
    const r = await withFallback('vcVerdict', live ? () => live.vcInterrogation(ctx, answers) : null, () => mock.vcInterrogation(ctx, answers))
    const fv = finalizeVerdict(ctx, r.data)
    if (fv.downgradeReason && r.source === 'gemini') fv.reaction += VC_DOWNGRADE_LINES[fv.downgradeReason](ctx)
    return { ...r, data: fv }
  },

  debrief: (ctx: GameContext) => withFallback('debrief', live ? () => live.debrief(ctx) : null, () => mock.debrief(ctx)),
}

export { readiness }
