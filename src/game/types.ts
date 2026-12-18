export type OriginId = 'student' | 'techy'
export type VenueId = 'coffee' | 'cowork' | 'vc'

/** The eight visible resources. `runway` and `valuation` are derived from the others (see sim.ts). */
export interface Resources {
  runway: number // months; Infinity when default alive
  cash: number // $K
  users: number
  mrr: number // $K / month
  product: number // 0–100
  brand: number // 0–100
  morale: number // 0–100
  valuation: number // $M, market-implied
}

/** Hidden levers that drive the derived numbers and the debrief. */
export interface Ledger {
  burn: number // $K / month gross spend
  equity: number // founder % ownership
  lastPricedPost: number | null // $M, set if you took a priced round
  marketMod: number // $M, set by market events
}

export type Stats = Resources & Ledger

export type Effect = {
  add?: Partial<Stats>
  mult?: Partial<Pick<Stats, 'users' | 'mrr' | 'cash'>>
  set?: Partial<Pick<Stats, 'lastPricedPost'>>
}

export type Tone = 'data' | 'vision' | 'deflect'

export interface CardOption {
  id: string
  label: string
  preview: string
  outcome: string
  effect: Effect
  months?: number // default 1
  tags?: string[] // concept tags used by the Professor
  pitchMod?: number // VC lobby cards only
  /** direct effect on the founder's own life meters (Life mode) */
  life?: Partial<{ social: number; functional: number; emotional: number }>
}

export interface DecisionCard {
  id: string
  /** 2 = Chapter 2 (after the seed round); default 1 */
  chapter?: 1 | 2
  venue: VenueId
  title: string
  kicker: string
  scenario: string
  options: CardOption[]
}

export interface DecisionLogEntry {
  month: number
  venue: VenueId | 'market'
  cardId: string
  cardTitle: string
  optionLabel: string
  tags: string[]
  before: Stats
  after: Stats
}

export interface Founder {
  name: string
  origin: OriginId
  /** the player's own startup idea ("your own startup" mode; needs live AI) */
  idea?: string
}

// ---- AI contracts (strict JSON) ----
export interface MarketEvent {
  headline: string
  body: string
  resourceDelta: Partial<Resources>
}

export interface VCAnswerOption {
  text: string
  tone: Tone
}

export interface VCInterrogation {
  questions: string[]
  reaction: string
  outcome: 'fund' | 'pass' | 'maybe'
  valuationDelta: number
  /** Extension: opening line + answer choices for each question (used in phase 1). */
  opener?: string
  options?: VCAnswerOption[][]
}

export interface DebriefMistake {
  decision: string
  concept: string
  explanation: string
}

export interface Debrief {
  grade: string
  strengths: string[]
  mistakes: DebriefMistake[]
  closingLine: string
}

export interface VCAnswer {
  question: string
  answer: string
  tone: Tone | 'free'
  score: number
}

export type EndReason = 'funded' | 'runway' | 'morale' | 'burnout'

export interface FundingTerms {
  preMoney: number // $M
  raise: number // $K
  postMoney: number // $M
  dilution: number // %
}
