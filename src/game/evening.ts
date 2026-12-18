/**
 * Evenings at home: one activity per night, chosen from 3–4 cards.
 *
 * Balance (see overnight() in life.ts: functional −1 −habit, emotional −1, social −0.5 every night):
 *  - a sensible habit (cook + sleep on time, a run, a call home) roughly cancels the nightly decay;
 *  - a bad streak (3 a.m. grind, doomscrolling, cigarettes) drops one meter by ~25 in four nights.
 * Cash is in game units (1 unit = ₹10,000) and stays small: evenings shape the founder, not the company.
 */
import { mulberry32 } from './rng'
import type { HomePose, Life, LifeMeters, Tier } from './life'

export type EveningKind = 'restore' | 'tempt' | 'neutral'

export interface EveningActivity {
  id: string
  title: string
  blurb: string
  pose: HomePose
  life: Partial<LifeMeters>
  stats?: Partial<{ cash: number; product: number; brand: number; morale: number }>
  smoke?: boolean
  minTier?: Tier
  maxTier?: Tier
  outcome: string
  /** restorative / tempting-but-costly / in between (drives which cards are offered together) */
  kind: EveningKind
  /** only offered in this chapter (2 = after the seed round) */
  chapter?: 1 | 2
  /** the founder leaves the house for this one (the interior shows them getting ready by the door) */
  out?: boolean
}

export const EVENINGS: EveningActivity[] = [
  {
    id: 'cook-sleep',
    title: 'Cook dal-rice, lights out by 11',
    blurb: 'Pressure cooker, two whistles, a spoon of ghee. Phone face-down. Proper sleep.',
    pose: 'cook',
    kind: 'restore',
    life: { functional: 4, emotional: 2 },
    stats: { cash: -0.02 },
    outcome: 'Hot dal, a full stomach, eight hours. Nothing dramatic happened tonight, and that is exactly why tomorrow will go better.',
  },
  {
    id: 'call-home',
    title: 'Video-call Amma and Appa',
    blurb: 'They will ask if you are eating properly. Answer honestly this time.',
    pose: 'phone',
    kind: 'restore',
    life: { emotional: 4, social: 3 },
    outcome: 'Amma held the phone too close and Appa asked about "the company" like it was a cricket score. You laughed more than you have all week.',
  },
  {
    id: 'lake-run',
    title: 'A run around the lake',
    blurb: 'Forty minutes on the lake path in the cool air, past the walkers and the stray dogs who know you now.',
    pose: 'workout',
    kind: 'restore',
    life: { functional: 5, emotional: 2 },
    outcome: 'Lungs burning, head clear. Somewhere around the second lap the problem you were stuck on quietly solved itself.',
  },
  {
    id: 'gym',
    title: 'Gym, then a protein-heavy dinner',
    blurb: 'You finally paid for the membership. Show up for it.',
    pose: 'workout',
    kind: 'restore',
    minTier: 2,
    life: { functional: 6, emotional: 2, social: 1 },
    stats: { cash: -0.3 },
    outcome: 'Sore shoulders, steady hands. Your body is the one piece of infrastructure you cannot replace, so you are maintaining it.',
  },
  {
    id: 'grind-3am',
    title: 'Work on the product till 3 a.m.',
    blurb: 'Close the laptop when the bug is dead. It is never dead at midnight.',
    pose: 'laptop',
    kind: 'tempt',
    life: { functional: -5, emotional: -2 },
    stats: { product: 3 },
    outcome: 'The feature shipped at 2:47 and the birds started before you slept. You will pay for this hour tomorrow, with interest.',
  },
  {
    id: 'doomscroll',
    title: 'Doomscroll for three hours',
    blurb: 'Just ten minutes of other founders announcing rounds. Just ten more.',
    pose: 'phone',
    kind: 'tempt',
    life: { emotional: -5, functional: -3 },
    outcome: 'Three hours, forty funding announcements, zero of them yours. You feel smaller and you slept badly. The phone won that one.',
  },
  {
    id: 'cigarette',
    title: 'Step out to the balcony for a cigarette',
    blurb: 'Five quiet minutes and a lungful of smoke. It does take the edge off. It also takes something with it.',
    pose: 'smoke',
    kind: 'tempt',
    smoke: true,
    life: { emotional: 3, functional: -6 },
    outcome: 'The first drag loosened your shoulders and the street noise went soft for a minute. Your chest felt it on the stairs, though, and the relief was gone before the stub was.',
  },
  {
    id: 'indiranagar-night',
    title: 'Friday night out in Indiranagar',
    blurb: 'Old college gang, loud music, a bill split eight ways that somehow still hurts.',
    pose: 'stand',
    out: true,
    kind: 'tempt',
    life: { social: 7, emotional: 1, functional: -4 },
    stats: { cash: -1 },
    outcome: 'You remembered you are a person, not just a pitch deck. You also remembered it at 1:30 a.m., with ₹10K less and an early meeting.',
  },
  {
    id: 'roommate-chai',
    title: 'Chai and a long talk with your roommate',
    blurb: 'Two cutting chais from the stall downstairs, the terrace, nowhere to be.',
    pose: 'sit',
    kind: 'restore',
    maxTier: 2,
    life: { social: 4, emotional: 3 },
    stats: { cash: -0.01 },
    outcome: 'He does not care about your burn rate, which is exactly why you could tell him you are scared. Saying it out loud made it smaller.',
  },
  {
    id: 'founder-meetup',
    title: 'Founder meetup at a taproom',
    blurb: 'Name tags, warm beer, one conversation that might matter.',
    pose: 'stand',
    out: true,
    kind: 'neutral',
    life: { social: 4, emotional: 1, functional: -1 },
    stats: { cash: -0.4, brand: 2 },
    outcome: 'Most of it was people pitching at each other. One operator gave you a number to call, and that alone was worth the cover charge.',
  },
  {
    id: 'read-learn',
    title: 'Read for an hour, take notes',
    blurb: 'That book on pricing has been on your table for a month.',
    pose: 'sit',
    kind: 'restore',
    life: { functional: 2, emotional: 2 },
    stats: { product: 1 },
    outcome: 'Three pages of notes and one idea you will steal shamelessly on Monday. A quiet evening that compounds.',
  },
  {
    id: 'biryani-binge',
    title: 'Order biryani and binge a show',
    blurb: 'One episode. Fine, the season. The raita is already warm.',
    pose: 'sit',
    kind: 'tempt',
    life: { emotional: 2, functional: -2 },
    stats: { cash: -0.08 },
    outcome: 'It was a good biryani and a forgettable show. Comfort is allowed; just notice how often you are reaching for it.',
  },
  {
    id: 'journal',
    title: 'Meditate, then journal for twenty minutes',
    blurb: 'Sit still. Write down what actually happened today, not the version for investors.',
    pose: 'sit',
    kind: 'restore',
    life: { emotional: 5, functional: 1 },
    outcome: 'On paper the day was not a disaster, just a hard Tuesday. Your breathing slowed down somewhere around the second page.',
  },
  {
    id: 'parents-dinner',
    title: 'Fly Amma and Appa down, take them to dinner',
    blurb: 'Book their tickets, pick a place with a proper thali, let Appa try to pay.',
    pose: 'phone',
    out: true,
    kind: 'restore',
    minTier: 3,
    life: { social: 7, emotional: 6 },
    stats: { cash: -1.5 },
    outcome: 'Appa told the waiter his son runs a company. Amma said nothing and just kept looking at you. Some returns do not show up on a cap table.',
  },
  {
    id: 'villa-site',
    title: 'Visit the villa site with the architect',
    blurb: 'Torches, wet concrete, a man with rolled-up drawings explaining where the light will fall.',
    pose: 'stand',
    out: true,
    kind: 'neutral',
    minTier: 4,
    life: { emotional: 4, social: 2, functional: -1 },
    outcome: 'You stood where the terrace will be and looked at the city you came to with one bag. Then you went home early, because Monday still exists.',
  },
  {
    id: 'team-celebrate',
    title: 'Celebrate the round with the team',
    blurb: 'Cake, too many speeches, someone crying in a good way.',
    pose: 'stand',
    out: true,
    kind: 'tempt',
    chapter: 2,
    life: { social: 6, emotional: 4, functional: -2 },
    stats: { morale: 4, cash: -1.2 },
    outcome: 'Your first hire gave a speech that was mostly about the bad months. The team will remember tonight longer than the press release.',
  },
  {
    id: 'call-mentor',
    title: 'Quietly call your first mentor',
    blurb: 'Before the congratulations pile up, call the person who took you seriously first.',
    pose: 'phone',
    kind: 'restore',
    chapter: 2,
    life: { emotional: 5, social: 2 },
    outcome: 'She was not surprised, only glad. "Now the real work starts," she said, and somehow that felt like a gift, not a warning.',
  },
]

export const eveningById = (id: string) => EVENINGS.find((e) => e.id === id)

/** Honest copy for the cigarette once it is a habit: the craving, not the relief. `smokes` counts tonight's. */
export function smokeCopy(smokes: number): { title: string; blurb: string; outcome: string } {
  const base = eveningById('cigarette')!
  if (smokes <= 1) return { title: base.title, blurb: base.blurb, outcome: base.outcome }
  if (smokes <= 3)
    return {
      title: 'The balcony again. One cigarette.',
      blurb: 'You told yourself it was a one-time thing. Your hands are already looking for the lighter.',
      outcome: 'You did not even want it so much as need it, and that is the part that should worry you. Your morning cough has started keeping score.',
    }
  return {
    title: 'Feed the craving',
    blurb: 'It is not relief any more, just the craving switched off for ten minutes. Your stamina is paying for it every night.',
    outcome: 'Ten minutes of quiet you bought with tomorrow\'s breath. The craving will be back before you sleep; it always is now.',
  }
}

/** Display copy for an activity given the founder's state (title/blurb/outcome can change with habit). */
export function eveningCopy(a: EveningActivity, life: Pick<Life, 'smokes' | 'tier'>, tonight = false) {
  if (a.smoke) return smokeCopy(life.smokes + (tonight ? 1 : 0))
  if (a.id === 'roommate-chai' && life.tier >= 2)
    return {
      title: 'Chai and a long talk with your flatmate',
      blurb: 'Two cups of ginger chai on the balcony, nowhere to be.',
      outcome: 'She does not care about your burn rate, which is exactly why you could tell her you are scared. Saying it out loud made it smaller.',
    }
  return { title: a.title, blurb: a.blurb, outcome: a.outcome }
}

/** Activity outcome line for after the choice (call with the life BEFORE doEvening). */
export function eveningOutcome(a: EveningActivity, lifeBefore: Pick<Life, 'smokes' | 'tier'>) {
  return eveningCopy(a, lifeBefore, true).outcome
}

function available(a: EveningActivity, life: Life, cash: number, chapter: 1 | 2) {
  if (a.minTier !== undefined && life.tier < a.minTier) return false
  if (a.maxTier !== undefined && life.tier > a.maxTier) return false
  if (a.chapter !== undefined && a.chapter !== chapter) return false
  const cost = -(a.stats?.cash ?? 0)
  if (cost > 0 && cost > Math.max(0, cash) * 0.25) return false // never spend a quarter of the bank on one evening
  return true
}

function pick<T>(arr: T[], rnd: () => number): T | undefined {
  if (!arr.length) return undefined
  return arr[Math.floor(rnd() * arr.length)]
}

/**
 * 3–4 cards for tonight: one restorative, one tempting-but-costly, the cigarette when it is
 * already a habit (or sometimes by chance), and a fourth from whatever fits. Deterministic for seed + day.
 */
export function eveningChoices(args: { life: Life; cash: number; chapter: 1 | 2; seed: number }): EveningActivity[] {
  const { life, cash, chapter, seed } = args
  const rnd = mulberry32((seed ^ Math.imul(life.day + 1, 0x9e3779b1)) >>> 0)
  const pool = EVENINGS.filter((a) => available(a, life, cash, chapter))
  const last = life.evenings[life.evenings.length - 1]
  const out: EveningActivity[] = []
  const take = (a: EveningActivity | undefined) => {
    if (a && !out.includes(a)) out.push(a)
  }
  const fresh = (a: EveningActivity) => a.id !== last

  // Chapter 2 night one: the round deserves its own evening.
  if (chapter === 2) {
    const special = pool.filter((a) => a.chapter === 2 && !life.evenings.includes(a.id))
    special.forEach(take)
  }
  // Restorative: when a meter is low, lean toward the one that repairs it.
  const restore = pool.filter((a) => a.kind === 'restore' && !a.chapter && fresh(a))
  const weakest = (['functional', 'emotional', 'social'] as const).reduce((m, k) => (life[k] < life[m] ? k : m), 'functional' as keyof LifeMeters)
  const fixers = life[weakest] < 45 ? restore.filter((a) => (a.life[weakest] ?? 0) >= 3) : []
  take(pick(fixers.length ? fixers : restore, rnd))
  // Tempting but costly (not the cigarette: that has its own slot).
  take(pick(pool.filter((a) => a.kind === 'tempt' && !a.smoke && !a.chapter && fresh(a)), rnd))
  // The cigarette: always there once you have started; otherwise it shows up now and then.
  const cig = pool.find((a) => a.smoke)
  const stressed = life.emotional < 40
  if (cig && (life.smokes > 0 || rnd() < (stressed ? 0.55 : 0.25))) take(cig)
  // Fill to 3 (sometimes 4) from the rest, preferring a neutral or another restorative card.
  const want = out.length >= 3 ? out.length : rnd() < 0.45 ? 4 : 3
  const rest = pool.filter((a) => !a.smoke && !a.chapter && !out.includes(a))
  const neutral = rest.filter((a) => a.kind !== 'tempt')
  while (out.length < Math.min(4, want)) {
    const a = pick(neutral.filter((x) => !out.includes(x)), rnd) ?? pick(rest.filter((x) => !out.includes(x)), rnd)
    if (!a) break
    take(a)
  }
  // Stable display order: restorative first, tempting last, the cigarette at the very end.
  const rank = (a: EveningActivity) => (a.chapter ? -1 : a.smoke ? 3 : a.kind === 'restore' ? 0 : a.kind === 'neutral' ? 1 : 2)
  return out.slice(0, 4).sort((a, b) => rank(a) - rank(b))
}

/** One-line evening prompt for the arrival screen, reflecting how the founder is doing. */
export function eveningPrompt(args: { life: Life; runway: number; name?: string; chapter: 1 | 2 }): string {
  const { life, runway, name, chapter } = args
  const first = name?.split(' ')[0]
  if (life.functional < 30) return `You look wrecked${first ? `, ${first}` : ''}. Be kind to yourself tonight; the company needs you upright more than it needs one more feature.`
  if (life.smokes >= 3 && life.emotional < 50) return 'I can see you eyeing the balcony. Ask yourself what you are actually trying to get away from tonight.'
  if (Number.isFinite(runway) && runway < 3) return 'The runway is short and your head knows it. Worrying all night will not add a single month, so choose something that lets you think clearly tomorrow.'
  if (life.emotional < 30) return 'Heavy day. You do not have to fix everything before you sleep; just do one thing that makes you feel human.'
  if (life.social < 30) return 'When did you last talk to someone who is not an investor or an employee? Tonight might be the night.'
  if (chapter === 2 && life.day % 3 === 0) return 'Funded, and still the same person climbing the stairs. Good. Spend this evening like someone who intends to last.'
  if ((life.functional + life.emotional + life.social) / 3 >= 65) return 'Good day. Look at you, actually coming home before midnight. Keep the streak going.'
  return 'Home. The laptop is right there, and so is everything else. How do you want to spend tonight?'
}
