/**
 * Life mode: the founder's own life, alongside the company.
 *
 * Three meters (0–100), read as the Jobs-to-be-Done split:
 *  - social:     status, family, friends, reputation
 *  - functional: health, energy, getting things done
 *  - emotional:  stress (inverted), confidence, happiness
 *
 * A lifestyle tier (0–4) is derived from how the company is doing AND how the founder is living.
 * It drives what you see: clothes, phone, ride, home. Good runs climb; burnout and bad habits slide.
 */
import type { OriginId } from './types'

export type Tier = 0 | 1 | 2 | 3 | 4
export type TimeOfDay = 'morning' | 'day' | 'evening' | 'night'
export type RideKind = 'bus' | 'scooter' | 'bike' | 'suv' | 'luxury'
export type HomeKind = 'pg' | 'flat' | 'apartment' | 'villa'
export type Outfit = 'worn' | 'casual' | 'smart' | 'blazer' | 'suit'

export interface LifeMeters {
  social: number
  functional: number
  emotional: number
}

export interface Life extends LifeMeters {
  tier: Tier
  /** 0..1 progress of the dream villa (only grows at tier 4) */
  homeBuild: number
  time: TimeOfDay
  /** cigarettes smoked as an evening activity; repeated use costs health every night */
  smokes: number
  /** story days lived (one working day + one evening per month of company time) */
  day: number
  /** set when the tier changed overnight, for the morning reveal */
  lastChange: null | { from: Tier; to: Tier; day: number }
  /** evening activity ids chosen, in order (feeds the debrief) */
  evenings: string[]
}

export interface TierInfo {
  name: string
  outfit: Outfit
  outfitLabel: string
  phone: string
  ride: RideKind
  rideLabel: string
  home: HomeKind
  homeLabel: string
}

export const TIERS: TierInfo[] = [
  {
    name: 'Struggling',
    outfit: 'worn',
    outfitLabel: 'Faded hoodie, rubber slippers',
    phone: 'Cracked four-year-old Android',
    ride: 'bus',
    rideLabel: 'City bus pass',
    home: 'pg',
    homeLabel: 'Shared PG room, Koramangala 6th Block',
  },
  {
    name: 'Hustling',
    outfit: 'casual',
    outfitLabel: 'Clean tee, jeans, sneakers',
    phone: 'Budget smartphone, screen guard intact',
    ride: 'scooter',
    rideLabel: 'Second-hand scooter',
    home: 'pg',
    homeLabel: 'Your own room in the same PG',
  },
  {
    name: 'Getting there',
    outfit: 'smart',
    outfitLabel: 'Pressed shirt, chinos',
    phone: 'Mid-range phone with a decent camera',
    ride: 'bike',
    rideLabel: 'Classic cruiser motorcycle',
    home: 'flat',
    homeLabel: '2BHK flat in HSR Layout',
  },
  {
    name: 'Funded',
    outfit: 'blazer',
    outfitLabel: 'Blazer over a crisp tee',
    phone: 'This year’s flagship',
    ride: 'suv',
    rideLabel: 'Compact SUV',
    home: 'apartment',
    homeLabel: 'Apartment in a gated society',
  },
  {
    name: 'Made it',
    outfit: 'suit',
    outfitLabel: 'Tailored suit, a good watch',
    phone: 'Flagship plus a smartwatch',
    ride: 'luxury',
    rideLabel: 'German luxury sedan',
    home: 'villa',
    homeLabel: 'Your villa, being built off Sarjapur Road',
  },
]

export const ORIGIN_TIER: Record<OriginId, Tier> = { student: 0, techy: 1 }

export const ORIGIN_METERS: Record<OriginId, LifeMeters> = {
  student: { social: 52, functional: 70, emotional: 66 },
  techy: { social: 48, functional: 58, emotional: 54 },
}

export function initialLife(origin: OriginId): Life {
  return {
    ...ORIGIN_METERS[origin],
    tier: ORIGIN_TIER[origin],
    homeBuild: 0,
    time: 'morning',
    smokes: 0,
    day: 1,
    lastChange: null,
    evenings: [],
  }
}

export const clamp01 = (v: number) => Math.max(0, Math.min(100, v))

export function lifeAverage(l: LifeMeters) {
  return (l.social + l.functional + l.emotional) / 3
}

/** 0 (wrecked) .. 1 (thriving): drives posture, walk speed and how worn the founder looks. */
export function wellbeing(l: LifeMeters) {
  return Math.max(0, Math.min(1, (l.functional * 0.6 + l.emotional * 0.4) / 100))
}

/**
 * Where the founder's lifestyle "should" be tonight. Company success lifts it;
 * a wrecked personal life pulls it down even when the company is fine.
 */
export interface TierArgs {
  origin: OriginId
  mrr: number
  funded: boolean
  runway: number
  chapter: 1 | 2
}

export function targetTier(args: TierArgs & { life: LifeMeters }): Tier {
  const { origin, mrr, funded, runway, life, chapter } = args
  // revenue, a closed round, and (in chapter 2) a year of paying yourself properly
  const company = (mrr >= 4 ? 1 : 0) + (mrr >= 15 ? 1 : 0) + (funded ? 2 : 0) + (chapter === 2 ? 1 : 0)
  const avg = lifeAverage(life)
  const lifeAdj = avg < 25 ? -2 : avg < 40 ? -1 : avg >= 70 ? 1 : 0
  const crunch = Number.isFinite(runway) && runway < 2 ? -1 : 0 // you stop paying yourself
  const t = Math.max(ORIGIN_TIER[origin], company) + lifeAdj + crunch
  return Math.max(0, Math.min(4, Math.round(t))) as Tier
}

/**
 * One night passes: habits and the grind take their toll. The lifestyle tier moves one step a night
 * (two upward when a big jump is due, e.g. the night the round lands); the villa rises at tier 4.
 */
export function overnight(life: Life, args: TierArgs): Life {
  const habit = life.smokes >= 3 ? 3 : life.smokes >= 1 ? 1 : 0
  const next: Life = {
    ...life,
    functional: clamp01(life.functional - 1 - habit),
    emotional: clamp01(life.emotional - 1),
    social: clamp01(life.social - 0.5),
    day: life.day + 1,
    time: 'morning',
  }
  const target = targetTier({ ...args, life: next })
  const gap = target - life.tier
  const step = gap >= 2 ? 2 : gap > 0 ? 1 : gap < 0 ? -1 : 0
  const tier = (life.tier + step) as Tier
  next.tier = tier
  next.lastChange = step ? { from: life.tier, to: tier, day: next.day } : null
  if (tier === 4) next.homeBuild = Math.min(1, life.homeBuild + 0.5)
  return next
}

/** Evening activity contract (content lives in evening.ts). */
export type HomePose = 'stand' | 'sit' | 'sleep' | 'smoke' | 'phone' | 'workout' | 'laptop' | 'cook'
