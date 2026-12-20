/**
 * One visit to a place: your private conversation with its AI keeper (the greeting first), which tab
 * is showing, and the little rewards activities gave. Reset every time you walk in.
 *
 * Room chat with live players lives in src/live/client.ts; this is only the AI side.
 */
import { create } from 'zustand'
import { ai, type AISource } from '../../ai/adapter'
import type { ChatBrief, ChatLine, ChatRequest } from '../../ai/prompts'
import type { LifeMeters } from '../../game/life'
import { PLACE_BY_ID } from '../../game/places'
import { useGame } from '../../game/store'
import { liveChatOn, useLive } from '../../live/client'
import { cleanText } from '../../live/filter'

export interface KeeperLine {
  key: string
  /** local clock, ms */
  at: number
  who: 'me' | 'keeper'
  text: string
  /** the AI keeper answering in place of a busy live keeper ("covering while Asha is busy") */
  cover?: string
  source?: AISource
}

export type Tab = 'chat' | 'activity'

interface VisitState {
  placeId: string | null
  lines: KeeperLine[]
  /** the AI keeper is "typing" */
  thinking: boolean
  /** quick replies already used this visit */
  used: string[]
  tab: Tab
  /** chat lines that arrived while the activity tab was showing */
  unread: number
}

export const useVisit = create<VisitState>(() => ({ placeId: null, lines: [], thinking: false, used: [], tab: 'chat', unread: 0 }))

let gen = 0
let seq = 0
let inflight = false
const key = () => `l${++seq}`

export function startVisit(id: string) {
  gen++
  inflight = false
  const p = PLACE_BY_ID[id]
  useVisit.setState({
    placeId: id,
    lines: p ? [{ key: key(), at: Date.now(), who: 'keeper', text: p.keeper.greeting }] : [],
    thinking: false,
    used: [],
    tab: 'chat',
    unread: 0,
  })
}

export function endVisit() {
  gen++
  inflight = false
  useVisit.setState({ placeId: null, lines: [], thinking: false, used: [], tab: 'chat', unread: 0 })
}

export function setTab(tab: Tab) {
  useVisit.setState(tab === 'chat' ? { tab, unread: 0 } : { tab })
}

export function markUsed(chip: string) {
  const used = useVisit.getState().used
  if (!used.includes(chip)) useVisit.setState({ used: [...used, chip] })
}

/** Something new in the chat (a keeper line, a room message) while you look at the activity. */
export function bumpUnread() {
  const s = useVisit.getState()
  if (s.tab !== 'chat') useVisit.setState({ unread: s.unread + 1 })
}

function push(line: Omit<KeeperLine, 'key' | 'at'>) {
  const s = useVisit.getState()
  useVisit.setState({ lines: [...s.lines, { ...line, key: key(), at: Date.now() }].slice(-60) })
  if (line.who === 'keeper') bumpUnread()
}

/** A scripted line from the keeper (an activity: "One cutting chai, coming up!"). */
export function keeperSays(text: string) {
  // a live player runs the counter (or you do): the AI keeper stays quiet
  const l = useLive.getState()
  if (liveChatOn(l) && l.room?.keeper) return
  if (useVisit.getState().placeId) push({ who: 'keeper', text })
}

function request(placeId: string, lines: ChatLine[]): ChatRequest {
  const g = useGame.getState()
  const brief: ChatBrief = { day: g.life.day, time: g.life.time }
  if (g.mode === 'learn') {
    brief.cash = g.stats.cash
    brief.mrr = g.stats.mrr
    brief.runway = g.stats.runway
    brief.users = g.stats.users
    if (g.founder?.idea) brief.idea = g.founder.idea
  }
  return {
    placeId,
    messages: lines,
    founder: { name: g.founder?.name ?? 'Founder', mode: g.mode, origin: g.founder?.origin ?? 'student' },
    brief,
  }
}

/** The last few lines, oldest first, ending with yours (what the server accepts). */
function tail(lines: { who: 'me' | 'keeper'; text: string }[]): ChatLine[] {
  const out: ChatLine[] = []
  for (const l of lines.slice(-8)) {
    const text = cleanText(l.text, 280)
    if (text) out.push({ from: l.who, text })
  }
  while (out.length && out[out.length - 1].from !== 'me') out.pop()
  return out
}

/** Say something to the AI keeper; the reply arrives as a keeper line. */
export function askKeeper(text: string) {
  const s = useVisit.getState()
  const clean = cleanText(text, 280)
  if (!s.placeId || !clean) return
  push({ who: 'me', text: clean })
  void pump()
}

async function pump() {
  if (inflight) return
  inflight = true
  const myGen = gen
  try {
    for (let guard = 0; guard < 4; guard++) {
      const s = useVisit.getState()
      const last = s.lines[s.lines.length - 1]
      if (!s.placeId || !last || last.who !== 'me') break
      useVisit.setState({ thinking: true })
      const ctx = tail(s.lines)
      if (!ctx.length) break
      const res = await ai.chat(request(s.placeId, ctx))
      if (myGen !== gen) return
      push({ who: 'keeper', text: res.data.text, source: res.source })
    }
  } finally {
    if (myGen === gen) {
      inflight = false
      useVisit.setState({ thinking: false })
    }
  }
}

/**
 * The live keeper hasn't answered you for a while: the AI keeper says something, clearly labelled.
 * `ctx` is the recent room conversation between you and the keeper, ending with yours.
 */
export async function coverKeeper(ctx: { who: 'me' | 'keeper'; text: string }[], label: string) {
  const s = useVisit.getState()
  const lines = tail(ctx)
  if (!s.placeId || inflight || !lines.length) return
  inflight = true
  const myGen = gen
  useVisit.setState({ thinking: true })
  try {
    const res = await ai.chat(request(s.placeId, lines))
    if (myGen !== gen) return
    push({ who: 'keeper', text: res.data.text, cover: label, source: res.source })
  } finally {
    if (myGen === gen) {
      inflight = false
      useVisit.setState({ thinking: false })
    }
  }
}

// ────────────────────────────────────────────────────────────── activity rewards (Learn mode only)

/** activity key → story day it last paid out */
const paid = new Map<string, number>()

export type Reward = { kind: 'given'; delta: Partial<LifeMeters> } | { kind: 'today' } | { kind: 'story' }

/**
 * An activity finished: in Learn mode, nudge the founder's life meters a little, once per activity per
 * day. Story mode is just for fun.
 */
export function reward(activity: string, delta: Partial<LifeMeters>): Reward {
  const g = useGame.getState()
  if (g.mode !== 'learn') return { kind: 'story' }
  const k = `${g.founder?.name ?? ''}|${activity}`
  if (paid.get(k) === g.life.day) return { kind: 'today' }
  paid.set(k, g.life.day)
  g.applyLife(delta)
  return { kind: 'given', delta }
}
