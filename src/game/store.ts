import { create } from 'zustand'
import { ai, type AISource } from '../ai/adapter'
import type { GameContext } from '../ai/context'
import type { FinalVerdict } from '../ai/vcRules'
import { AIHttpError } from '../ai/adapter'
import { cardById, nextCard } from './cards'
import { ideaBatches, loadIdeaCache, saveIdeaCache } from './idea'
import { EVENINGS } from './evening'
import { initialLife, overnight, type Life, type LifeMeters, type Tier } from './life'
import { addLife, lifeFromDecision, lifePitch } from './lifeRules'
import { applyEffect, derive, diffVisible, initialStats, isLost, tickMonths, termsFor } from './sim'
import type {
  Debrief,
  DecisionCard,
  DecisionLogEntry,
  EndReason,
  Founder,
  FundingTerms,
  MarketEvent,
  Resources,
  Stats,
  VCAnswer,
  VenueId,
} from './types'

export type Phase = 'title' | 'street' | 'venue' | 'vc' | 'home' | 'ending' | 'debrief'
/** learn: the founder course (decisions, VC, debrief). story: explore the city, no clock, no fail state. */
export type GameMode = 'learn' | 'story'

export interface HomeActivityResult {
  id: string
  result: { lifeDelta: Partial<LifeMeters>; statsDelta: Partial<Resources> }
}

/** A short street-level message (closed doors, nudges). */
export interface Toast {
  id: number
  text: string
}

export interface CardResult {
  optionId: string
  outcome: string
  delta: Partial<Resources>
  months: number
}

export interface WireItem {
  id: number
  event: MarketEvent
  source: AISource
}

interface GameState {
  phase: Phase
  seed: number
  founder: Founder | null
  stats: Stats
  startStats: Stats
  month: number
  cumNetBurn: number
  log: DecisionLogEntry[]
  seen: string[]
  venue: VenueId | null
  cardId: string | null
  cardResult: CardResult | null
  pendingEnd: EndReason | null
  decisionsSinceEvent: number
  usedEvents: string[]
  wire: WireItem | null
  hudPulse: { id: number; delta: Partial<Resources> }
  pitchMod: number
  vcVisits: number
  vcAnswers: VCAnswer[]
  vcHistory: { month: number; outcome: string; reaction: string }[]
  endReason: EndReason | null
  terms: FundingTerms | null
  debrief: { data: Debrief; source: AISource } | null
  transition: number // increments to trigger a fade

  // ---- Life mode ----
  life: Life
  chapter: 1 | 2
  /** nights slept in chapter 2 (the finale comes after the fourth) */
  ch2Nights: number
  homeActivity: HomeActivityResult | null
  morning: null | { from: Tier; to: Tier; day: number; villaDone?: boolean }
  /** last life change from a work decision, for the result screen */
  lifePulse: { id: number; delta: Partial<LifeMeters> }
  toast: Toast | null
  mode: GameMode
  /** the place panel that is open (a PLACES id), over the street */
  place: string | null
  openPlace: (id: string) => void
  closePlace: () => void
  /** Story mode: explore with this founder (no company, no clock) */
  startStory: (f: Founder) => void
  /** Story mode: change the time of day */
  setTime: (t: Life['time']) => void
  /** a place activity nudged the founder's own life meters */
  applyLife: (d: Partial<LifeMeters>) => void
  /** true once the chapter-2 finale ending is showing */
  epilogue: boolean

  // ---- Your own startup ----
  /** cards rewritten around the player's idea, by card id */
  ideaCards: Record<string, DecisionCard>
  /** card ids whose rewrite is still on its way */
  ideaPending: string[]
  /** drop a pending rewrite and play the standard card */
  skipIdeaCard: (id: string) => void

  startRun: (f: Founder) => void
  enterVenue: (v: VenueId) => void
  choose: (optionId: string) => void
  leaveVenue: () => void
  startPitch: () => void
  resolvePitch: (answers: VCAnswer[], verdict: FinalVerdict) => void
  leaveVC: () => void
  toDebrief: () => void
  setDebrief: (d: { data: Debrief; source: AISource }) => void
  dismissWire: () => void
  playAgain: (sameFounder: boolean) => void
  enterHome: () => void
  doEvening: (id: string) => void
  sleep: () => void
  dismissMorning: () => void
  startChapter2: () => void
  showToast: (text: string) => void
  /** venues with work left today, for the go-to bar and door logic */
  canEnter: (v: VenueId | 'home') => true | string
  ctx: () => GameContext
}

const blank = derive({
  runway: 0, cash: 0, users: 0, mrr: 0, product: 0, brand: 0, morale: 0, valuation: 0,
  burn: 2, equity: 100, lastPricedPost: null, marketMod: 0,
})

let pulseId = 0
let wireId = 0

export const useGame = create<GameState>((set, get) => ({
  phase: 'title',
  seed: 1,
  founder: null,
  stats: blank,
  startStats: blank,
  month: 0,
  cumNetBurn: 0,
  log: [],
  seen: [],
  venue: null,
  cardId: null,
  cardResult: null,
  pendingEnd: null,
  decisionsSinceEvent: 0,
  usedEvents: [],
  wire: null,
  hudPulse: { id: 0, delta: {} },
  pitchMod: 0,
  vcVisits: 0,
  vcAnswers: [],
  vcHistory: [],
  endReason: null,
  terms: null,
  debrief: null,
  transition: 0,
  life: initialLife('student'),
  chapter: 1,
  ch2Nights: 0,
  homeActivity: null,
  morning: null,
  lifePulse: { id: 0, delta: {} },
  toast: null,
  mode: 'learn',
  place: null,
  epilogue: false,
  ideaCards: {},
  ideaPending: [],

  ctx: () => {
    const s = get()
    return {
      seed: s.seed,
      founder: s.founder!,
      stats: s.stats,
      startStats: s.startStats,
      month: s.month,
      log: s.log,
      cumNetBurn: s.cumNetBurn,
      vcHistory: s.vcHistory,
      pitchMod: s.pitchMod + lifePitch(s.life),
      endReason: s.endReason,
      terms: s.terms,
      vcAnswers: s.vcAnswers,
      usedEvents: s.usedEvents,
      life: s.life,
      chapter: s.chapter,
    }
  },

  openPlace: (id) => {
    const s = get()
    if (s.phase !== 'street' || s.place) return
    set({ place: id })
  },
  closePlace: () => set({ place: null }),

  startStory: (founder) => {
    get().startRun({ ...founder, idea: undefined })
    set({ mode: 'story', life: { ...get().life, time: 'morning' } })
  },

  setTime: (t) => set({ life: { ...get().life, time: t } }),

  applyLife: (d) => {
    const s = get()
    set({ life: addLife(s.life, d), lifePulse: { id: ++pulseId, delta: d } })
  },

  startRun: (founder) => {
    const stats = initialStats(founder)
    set({
      mode: 'learn',
      place: null,
      phase: 'street',
      seed: (Math.random() * 1e9) | 0,
      founder,
      stats,
      startStats: stats,
      month: 1,
      cumNetBurn: 0,
      log: [],
      seen: [],
      venue: null,
      cardId: null,
      cardResult: null,
      pendingEnd: null,
      decisionsSinceEvent: 0,
      usedEvents: [],
      wire: null,
      pitchMod: 0,
      vcVisits: 0,
      vcAnswers: [],
      vcHistory: [],
      endReason: null,
      terms: null,
      debrief: null,
      transition: get().transition + 1,
      life: initialLife(founder.origin),
      chapter: 1,
      ch2Nights: 0,
      homeActivity: null,
      morning: null,
      toast: null,
      epilogue: false,
      ideaCards: founder.idea ? loadIdeaCache(founder) : {},
      ideaPending: [],
    })
    if (founder.idea) void writeIdeaCards(1)
  },

  skipIdeaCard: (id) => set({ ideaPending: get().ideaPending.filter((x) => x !== id) }),

  enterVenue: (v) => {
    const s = get()
    if (s.phase !== 'street') return
    if (s.mode === 'story') {
      get().openPlace(v)
      return
    }
    const life = { ...s.life, time: 'day' as const }
    const next = nextCard(v, s.seen, s.chapter)
    if (v === 'vc' && !next && s.chapter === 1) {
      set({ phase: 'vc', venue: v, cardId: null, cardResult: null, vcAnswers: [], transition: s.transition + 1, life })
      return
    }
    set({ phase: 'venue', venue: v, cardId: next?.id ?? null, cardResult: null, transition: s.transition + 1, life })
  },

  choose: (optionId) => {
    const s = get()
    if (!s.cardId || s.cardResult) return
    if (s.ideaPending.includes(s.cardId)) return
    const card = resolveCard(s, s.cardId)
    const opt = card.options.find((o) => o.id === optionId)!
    const months = opt.months ?? 1
    const before = s.stats
    const afterEffect = applyEffect(before, opt.effect)
    const after = tickMonths(afterEffect, months)
    let burned = 0
    {
      let t = afterEffect
      for (let i = 0; i < months; i++) {
        burned += t.burn - t.mrr
        t = tickMonths(t, 1)
      }
    }
    // The work spills into your life: team mood, reputation, long grinds, money fear.
    const lifeDelta = lifeFromDecision(diffVisible(before, after), opt.life, months, after.runway)
    let afterLife = after
    if (s.life.functional < 30) afterLife = applyEffect(after, { add: { morale: -2 } }) // running on fumes
    const delta2 = diffVisible(before, afterLife)
    const entry: DecisionLogEntry = {
      month: s.month,
      venue: card.venue,
      cardId: card.id,
      cardTitle: card.title,
      optionLabel: opt.label,
      tags: opt.tags ?? [],
      before,
      after: afterLife,
    }
    set({
      stats: afterLife,
      life: addLife(s.life, lifeDelta),
      lifePulse: { id: ++pulseId, delta: lifeDelta },
      month: s.month + months,
      cumNetBurn: s.cumNetBurn + burned,
      log: [...s.log, entry],
      seen: [...s.seen, card.id],
      cardResult: { optionId, outcome: opt.outcome, delta: delta2, months },
      pendingEnd: isLost(afterLife),
      pitchMod: s.pitchMod + (opt.pitchMod ?? 0),
      decisionsSinceEvent: s.decisionsSinceEvent + (card.venue === 'vc' ? 0 : 1),
      hudPulse: { id: ++pulseId, delta: delta2 },
    })
  },

  leaveVenue: () => {
    const s = get()
    if (s.pendingEnd) {
      set({ phase: 'ending', endReason: s.pendingEnd, transition: s.transition + 1 })
      return
    }
    // VC lobby card resolved → straight into the partner meeting (chapter 1 only).
    if (s.venue === 'vc' && s.cardResult && s.chapter === 1) {
      set({ phase: 'vc', cardId: null, cardResult: null, vcAnswers: [], transition: s.transition + 1 })
      return
    }
    // An empty visit (nothing on the calendar) doesn't end the day.
    const worked = !!s.cardResult
    set({
      phase: 'street',
      venue: null,
      cardId: null,
      cardResult: null,
      transition: s.transition + 1,
      life: { ...s.life, time: worked ? 'evening' : s.life.time === 'day' ? 'morning' : s.life.time },
    })
    if (s.decisionsSinceEvent >= 2) {
      set({ decisionsSinceEvent: 0 })
      void fireMarketEvent()
    }
  },

  startPitch: () => set({ phase: 'vc', vcAnswers: [] }),

  resolvePitch: (answers, verdict) => {
    const s = get()
    const before = s.stats
    let after = before
    let terms: FundingTerms | null = null
    const history = [...s.vcHistory, { month: s.month, outcome: verdict.outcome, reaction: verdict.reaction }]
    if (verdict.outcome === 'fund' && verdict.terms) {
      terms = verdict.terms
      after = derive({
        ...before,
        cash: before.cash + terms.raise,
        equity: before.equity * (1 - terms.dilution / 100),
        lastPricedPost: terms.postMoney,
        brand: before.brand + 10,
        morale: before.morale + 15,
      })
      // Show the priced valuation on the HUD.
      after = { ...after, valuation: terms.postMoney }
    } else {
      const bump = verdict.outcome === 'maybe' ? { brand: 2, morale: -3 } : { morale: -10, brand: -2 }
      after = tickMonths(
        applyEffect(before, { add: { ...bump, marketMod: Math.min(0, verdict.valuationDelta) * 0.3 } }),
        1,
      )
    }
    const delta = diffVisible(before, after)
    const entry: DecisionLogEntry = {
      month: s.month,
      venue: 'vc',
      cardId: 'partner-meeting',
      cardTitle: `Partner meeting with Vikram Shetty (${verdict.outcome === 'fund' ? 'funded' : verdict.outcome === 'maybe' ? 'come back later' : 'passed'})`,
      optionLabel: answers.map((a) => `"${a.answer.slice(0, 60)}"`).join(' / '),
      tags: ['vc-' + verdict.outcome],
      before,
      after,
    }
    const pitchLife: Partial<LifeMeters> =
      verdict.outcome === 'fund'
        ? { emotional: 18, social: 14 }
        : verdict.outcome === 'maybe'
          ? { emotional: -4 }
          : { emotional: -10, social: -3 }
    set({
      life: addLife(s.life, pitchLife),
      lifePulse: { id: ++pulseId, delta: pitchLife },
      stats: after,
      vcAnswers: answers,
      vcHistory: history,
      vcVisits: s.vcVisits + 1,
      log: [...s.log, entry],
      month: verdict.outcome === 'fund' ? s.month : s.month + 1,
      cumNetBurn: verdict.outcome === 'fund' ? s.cumNetBurn : s.cumNetBurn + (before.burn - before.mrr),
      terms,
      hudPulse: { id: ++pulseId, delta },
      pendingEnd: verdict.outcome === 'fund' ? 'funded' : isLost(after),
    })
  },

  leaveVC: () => {
    const s = get()
    if (s.pendingEnd) {
      set({ phase: 'ending', endReason: s.pendingEnd, transition: s.transition + 1 })
      return
    }
    set({ phase: 'street', venue: null, transition: s.transition + 1, life: { ...s.life, time: 'evening' } })
  },

  toDebrief: () => set({ phase: 'debrief' }),
  setDebrief: (d) => set({ debrief: d }),
  dismissWire: () => set({ wire: null }),

  canEnter: (v) => {
    const s = get()
    if (s.mode === 'story') return true
    const t = s.life.time
    if (v === 'home') {
      if (t === 'evening') return true
      return anyWorkLeft(s) ? 'You only just left home. The day is waiting.' : true
    }
    if (t === 'evening') return 'Closed for the night. Head home.'
    if (s.chapter === 2 && !nextCard(v, s.seen, 2)) return 'Nothing on your calendar here today.'
    return true
  },

  showToast: (text) => set({ toast: { id: ++pulseId, text } }),

  enterHome: () => {
    const s = get()
    if (s.phase !== 'street') return
    if (s.mode === 'story') {
      get().openPlace('home')
      return
    }
    set({ phase: 'home', homeActivity: null, life: { ...s.life, time: 'night' }, transition: s.transition + 1 })
  },

  doEvening: (id) => {
    const s = get()
    if (s.phase !== 'home' || s.homeActivity) return
    const a = EVENINGS.find((e) => e.id === id)
    if (!a) return
    const life = addLife(s.life, a.life)
    life.smokes = s.life.smokes + (a.smoke ? 1 : 0)
    life.evenings = [...s.life.evenings, a.id]
    const add = a.stats ?? {}
    const before = s.stats
    const after = applyEffect(before, { add })
    const statsDelta = diffVisible(before, after)
    set({
      life,
      stats: after,
      homeActivity: { id, result: { lifeDelta: a.life, statsDelta } },
      lifePulse: { id: ++pulseId, delta: a.life },
      hudPulse: { id: ++pulseId, delta: statsDelta },
    })
  },

  sleep: () => {
    const s = get()
    if (s.phase !== 'home') return
    const st = s.stats
    const life = overnight(s.life, {
      origin: s.founder?.origin ?? 'student',
      mrr: st.mrr,
      funded: !!s.terms,
      runway: st.runway,
      chapter: s.chapter,
    })
    const ch2Nights = s.chapter === 2 ? s.ch2Nights + 1 : 0
    const base = {
      life,
      ch2Nights,
      homeActivity: null,
      transition: s.transition + 1,
      morning: life.lastChange
        ? { ...life.lastChange }
        : s.life.homeBuild < 1 && life.homeBuild >= 1
          ? { from: life.tier, to: life.tier, day: life.day, villaDone: true }
          : null,
    }
    if (life.functional <= 0 || life.emotional <= 0) {
      set({ ...base, phase: 'ending', endReason: 'burnout', morning: null })
      return
    }
    if (s.chapter === 2 && ch2Nights >= 4) {
      set({ ...base, phase: 'ending', endReason: 'funded', epilogue: true, morning: null })
      return
    }
    const lost = isLost(st)
    if (lost) {
      set({ ...base, phase: 'ending', endReason: lost, morning: null })
      return
    }
    set({ ...base, phase: 'street' })
  },

  dismissMorning: () => set({ morning: null }),

  startChapter2: () => {
    const s = get()
    set({
      phase: 'street',
      chapter: 2,
      ch2Nights: 0,
      endReason: null,
      pendingEnd: null,
      venue: null,
      cardId: null,
      cardResult: null,
      epilogue: false,
      life: { ...s.life, time: 'evening' },
      transition: s.transition + 1,
    })
    get().showToast('The money has landed. Go home and tell someone.')
    if (s.founder?.idea) void writeIdeaCards(2)
  },

  playAgain: (same) => {
    const f = get().founder
    if (same && f) get().startRun(f)
    else set({ phase: 'title', founder: f, transition: get().transition + 1 })
  },
}))

async function fireMarketEvent() {
  const ctx = useGame.getState().ctx()
  const res = await ai.marketEvent(ctx)
  const s = useGame.getState()
  if (s.phase !== 'street' && s.phase !== 'venue') return
  const ev = res.data
  const d = ev.resourceDelta
  const before = s.stats
  const after = applyEffect(before, {
    add: {
      cash: d.cash ?? 0,
      users: d.users ?? 0,
      mrr: d.mrr ?? 0,
      product: d.product ?? 0,
      brand: d.brand ?? 0,
      morale: d.morale ?? 0,
      marketMod: d.valuation ?? 0,
    },
  })
  const delta = diffVisible(before, after)
  const entry: DecisionLogEntry = {
    month: s.month,
    venue: 'market',
    cardId: 'market',
    cardTitle: ev.headline,
    optionLabel: '(market event)',
    tags: ['market'],
    before,
    after,
  }
  useGame.setState({
    stats: after,
    log: [...s.log, entry],
    usedEvents: [...s.usedEvents, ev.headline],
    wire: { id: ++wireId, event: ev, source: res.source },
    hudPulse: { id: ++pulseId, delta },
  })
  const lost = isLost(after)
  if (lost) setTimeout(() => useGame.setState({ phase: 'ending', endReason: lost }), 2500)
}

export { termsFor }

/** The card as the player sees it: their startup's version when there is one. */
export function resolveCard(s: { ideaCards: Record<string, DecisionCard> }, id: string): DecisionCard {
  return s.ideaCards[id] ?? cardById(id)
}

/** Ask live AI to rewrite this chapter's cards around the player's idea, in parallel batches. */
async function writeIdeaCards(chapter: 1 | 2) {
  const start = useGame.getState()
  const founder = start.founder
  if (!founder?.idea) return
  const seed = start.seed
  const batches = ideaBatches(chapter)
    .map((b) => b.filter((id) => !start.ideaCards[id] && !start.seen.includes(id)))
    .filter((b) => b.length)
  if (!batches.length) return
  useGame.setState({ ideaPending: [...new Set([...start.ideaPending, ...batches.flat()])] })

  let refused = false
  let failed = 0
  await Promise.all(
    batches.map(async (ids) => {
      let cards: DecisionCard[] = []
      try {
        if (!refused) cards = await ai.ideaCards(founder, ids)
      } catch (err) {
        if (err instanceof AIHttpError && err.status === 422) refused = true
        else failed++
      }
      const s = useGame.getState()
      if (s.seed !== seed) return // a new run started meanwhile
      const next = { ...s.ideaCards }
      for (const c of cards) if (s.ideaPending.includes(c.id)) next[c.id] = c
      useGame.setState({ ideaCards: next, ideaPending: s.ideaPending.filter((id) => !ids.includes(id)) })
      if (cards.length) saveIdeaCache(founder, next)
    }),
  )
  const s = useGame.getState()
  if (s.seed !== seed) return
  if (refused) {
    useGame.setState({ ideaPending: [] })
    s.showToast("Prof. Meera couldn't build a story around that idea, so you're playing the standard one.")
  } else if (failed === batches.length) {
    s.showToast('Live AI is busy right now, so these dilemmas are the standard ones.')
  }
}

/** Is there anything left to do today at any venue? */
function anyWorkLeft(s: { chapter: 1 | 2; seen: string[] }) {
  if (s.chapter === 1) return true // the VC is always there to pitch
  return (['coffee', 'cowork', 'vc'] as const).some((v) => !!nextCard(v, s.seen, 2))
}
