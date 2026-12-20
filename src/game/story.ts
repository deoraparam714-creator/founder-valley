/**
 * Story mode: "First week in Bengaluru", a light chain of things to do that walks you around the city.
 * No clock, no fail state; each step is optional. Progress is evaluated by <StoryTracker/> a few times a second.
 */
import { create } from 'zustand'
import { PLACE_GEO_BY_ID, RENTALS } from '../world/city/plan'

export interface StoryCtx {
  visited: Set<string>
  districts: Set<string>
  vehicleKind: string | null
  /** vehicle kinds driven at least once */
  drove: Set<string>
  x: number
  z: number
  time: 'morning' | 'day' | 'evening' | 'night'
}

export interface Quest {
  id: string
  title: string
  text: string
  /** Prof. Meera's line when you finish it */
  line: string
  /** where the waypoint goes (may depend on progress) */
  target: (c: StoryCtx) => { x: number; z: number; label: string; place?: string } | null
  done: (c: StoryCtx) => boolean
}

const place = (id: string, label?: string) => {
  const g = PLACE_GEO_BY_ID[id]
  return { x: g.x, z: g.z, label: label ?? id, place: id }
}
const yard = (id: string, label: string) => {
  const r = RENTALS.find((s) => s.id === id)!
  return { x: (r.yard.x0 + r.yard.x1) / 2, z: (r.yard.z0 + r.yard.z1) / 2, label }
}
const near = (c: StoryCtx, id: string, r: number) => {
  const g = PLACE_GEO_BY_ID[id]
  return Math.hypot(c.x - g.x, c.z - g.z) < r
}

export const QUESTS: Quest[] = [
  {
    id: 'chai',
    title: 'Chai first',
    text: "Walk to Ravi's Chai Point on Food Street, just across 80 Feet Road, and ask him what's up.",
    line: 'Every Bengaluru story starts with chai. Ravi has watched this street change for 25 years. Best market research in the city, and it costs ten rupees.',
    target: () => place('chai', "Ravi's Chai Point"),
    done: (c) => c.visited.has('chai'),
  },
  {
    id: 'wheels',
    title: 'Get wheels',
    text: 'Rent a scooter or a bike at GoKey Rentals on 80 Feet Road, then ride it.',
    line: 'Now the city is yours. Keep left, give way to buses, and never argue with an auto driver.',
    target: () => yard('rent-80ft-w', 'GoKey Rentals'),
    done: (c) => c.vehicleKind !== null || c.drove.size > 0,
  },
  {
    id: 'techpark',
    title: 'The other side of the dream',
    text: 'Head north up Residency Road to Orbit Tech Park and meet Kavya in the lobby.',
    line: 'Forty thousand people in those towers have a salary and a safe path. Kavya is asking herself if she wants yours. Listen to why.',
    target: () => place('techpark', 'Orbit Tech Park'),
    done: (c) => c.visited.has('techpark'),
  },
  {
    id: 'metro',
    title: 'Ride the purple line',
    text: 'Take the metro from Tech Park Metro to MG Road. Walk in at the station entrance and pick your stop.',
    line: 'Fast, cheap, on time. Notice how many startups are just "the metro, but for something else".',
    target: () => place('metro-tech', 'Tech Park Metro'),
    done: (c) => c.visited.has('metro-mg') || near(c, 'metro-mg', 20),
  },
  {
    id: 'mentor',
    title: 'Meet your mentor',
    text: 'Prof. Meera Iyer teaches at Vidya Institute of Technology on Hosur Road. Go and say hello.',
    line: "There you are! Ask me anything, any time. When you're ready to build a company, start Learn mode from the title screen.",
    target: () => place('college', 'Vidya Institute of Technology'),
    done: (c) => c.visited.has('college'),
  },
  {
    id: 'truck',
    title: 'Horn OK Please',
    text: 'Rent a truck at Highway Truck Rentals in Peenya and deliver it to KR Flower Market.',
    line: 'Logistics is where good ideas go to get real. Now you know why delivery startups obsess over every kilometre.',
    target: (c) => (c.vehicleKind === 'truck' ? place('flowers', 'KR Flower Market') : yard('rent-trucks', 'Highway Truck Rentals')),
    done: (c) => c.vehicleKind === 'truck' && near(c, 'flowers', 28),
  },
  {
    id: 'lake',
    title: 'Sunset at Ulsoor',
    text: 'Visit the Lake View Boat Club at Ulsoor Lake. Tip: the sun button changes the time of day.',
    line: 'Founders forget this part. The lake will be here after every bad week. So will you.',
    target: () => place('boatclub', 'Lake View Boat Club'),
    done: (c) => c.visited.has('boatclub'),
  },
  {
    id: 'people',
    title: 'Talk to the city',
    text: 'Chat with the people at 8 different places. Every keeper has a story, and some counters are run by real players.',
    line: "That's how you find a problem worth solving: talk to people until one of them describes your startup without knowing it.",
    target: () => null,
    done: (c) => c.visited.size >= 8,
  },
]

interface StoryState {
  /** index of the active quest (QUESTS.length = all done) */
  step: number
  visited: string[]
  districts: string[]
  drove: string[]
  /** the last completed quest, for the banner */
  justDone: { id: number; quest: Quest } | null
  reset: () => void
}

export const useStory = create<StoryState>((set) => ({
  step: 0,
  visited: [],
  districts: [],
  drove: [],
  justDone: null,
  reset: () => set({ step: 0, visited: [], districts: [], drove: [], justDone: null }),
}))
