/**
 * "Your own startup" mode: the scripted cards, rewritten by live AI around the
 * player's idea. Only words change; every option keeps its effects, so the
 * balance and the Professor's concept tags stay exactly as tuned.
 */
import { validIdeaCard } from '../ai/prompts'
import { cardById, CARDS } from './cards'
import { CARDS_CH2 } from './cards2'
import { hashStr } from './rng'
import type { DecisionCard, Founder, VenueId } from './types'

/** Bump when the rewrite prompt changes, so old cached rewrites are dropped. */
const PROMPT_VERSION = 1

/**
 * Requests in the order cards are met: the first card of every venue first.
 * Chapter 1 → five requests of two or three cards; chapter 2 → one.
 */
export function ideaBatches(chapter: 1 | 2): string[][] {
  const list = chapter === 2 ? CARDS_CH2 : CARDS
  const byVenue = (['coffee', 'cowork', 'vc'] as VenueId[]).map((v) => list.filter((c) => c.venue === v).map((c) => c.id))
  const rounds = Math.max(...byVenue.map((l) => l.length))
  const out: string[][] = []
  for (let i = 0; i < rounds; i++) {
    const batch = byVenue.map((l) => l[i]).filter(Boolean)
    if (batch.length) out.push(batch)
  }
  return out
}

const cacheKey = (f: Founder) => `fv-idea:${PROMPT_VERSION}:${f.origin}:${hashStr((f.idea ?? '').toLowerCase())}`

/** Rewrites kept from earlier runs with the same idea (replays cost nothing). */
export function loadIdeaCache(f: Founder): Record<string, DecisionCard> {
  try {
    const raw = JSON.parse(localStorage.getItem(cacheKey(f)) ?? '{}')
    const out: Record<string, DecisionCard> = {}
    for (const [id, card] of Object.entries(raw)) {
      const original = cardById(id)
      const ok = original ? validIdeaCard(card, original) : null
      if (ok) out[id] = ok
    }
    return out
  } catch {
    return {}
  }
}

export function saveIdeaCache(f: Founder, cards: Record<string, DecisionCard>) {
  try {
    localStorage.setItem(cacheKey(f), JSON.stringify(cards))
  } catch {
    // storage full or blocked: rewrites are just not kept
  }
}
