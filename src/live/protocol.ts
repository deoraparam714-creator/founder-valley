/**
 * Live play: the wire format between the game and /api/live, shared by browser and server.
 *
 * The game has no sockets (static Vite build + Vercel Edge Functions), so everything is short polling:
 *  - on the street, every ~3 s: "here is where I am, who is near me?"     (ghosts)
 *  - with a place panel open, every ~2 s: "who is in this room, anything new?" (room chat + live counter)
 * Both ride on one `tick` request. Pure TypeScript: no DOM, no Node.
 */

export const LIVE = {
  /** room poll while a place panel is open (backs off when the room is quiet) */
  ROOM_MS: 2000,
  ROOM_IDLE_MS: [2000, 4000, 8000] as const,
  /** position updates on the street */
  GHOST_MS: 3000,
  /** position updates while you stand at a counter (you can't move then) */
  GHOST_ROOM_MS: 8000,
  /** a live keeper who hasn't polled for this long has left the counter */
  KEEPER_TTL_MS: 20_000,
  /** a visitor who hasn't polled for this long has left the place */
  VISITOR_TTL_MS: 15_000,
  /** a player who hasn't sent a position for this long disappears from the street */
  GHOST_TTL_MS: 12_000,
  GHOST_RADIUS: 250,
  GHOST_MAX: 25,
  /** characters per chat message */
  MSG_MAX: 280,
  /** characters in a display name, before the tag */
  NAME_MAX: 24,
  /** messages kept per room, and for how long */
  ROOM_KEEP: 50,
  ROOM_TTL_S: 1800,
  /** history shown to someone walking in */
  JOIN_HISTORY_MS: 15 * 60_000,
  /** the AI keeper covers when a live keeper hasn't answered a visitor for this long */
  COVER_MS: 45_000,
  /** a player shows "typing…" for this long after a keystroke */
  TYPING_MS: 4000,
} as const

/** Vehicle kinds a ghost can be driving (mirrors DriveKind in world/city/plan.ts). */
export const GHOST_VEHICLES = ['scooter', 'bike', 'auto', 'hatch', 'suv', 'luxury', 'truck', 'bus'] as const
export type GhostVehicle = (typeof GHOST_VEHICLES)[number]

/** k: the live keeper at the counter, v: a visitor, s: a system line ("Asha is at the counter now") */
export type Role = 'k' | 'v' | 's'

export interface LiveMsg {
  id: string
  /** server time, ms */
  at: number
  /** public id of the sender (never the private player id) */
  from: string
  /** display name, e.g. "Asha #3FA" */
  n: string
  r: Role
  text: string
}

export interface Ghost {
  id: string
  n: string
  x: number
  z: number
  h: number
  v: GhostVehicle | null
  /** server time of this position, ms */
  t: number
}

export interface Person {
  id: string
  n: string
  /** running the counter */
  k: boolean
  /** typed in the last few seconds */
  ty: boolean
}

export interface RoomView {
  id: string
  keeper: { id: string; n: string } | null
  here: Person[]
  msgs: LiveMsg[]
  /** too many players here already: you get the AI keeper */
  full?: boolean
}

/** Proof that you claimed a counter at `kt` (server-signed, so nobody can forge an earlier claim). */
export interface Claim {
  room: string
  kt: number
  ks: string
}

export interface PosIn {
  x: number
  z: number
  h: number
  v: GhostVehicle | null
}

export type LiveRequest =
  | {
      op: 'tick'
      pid: string
      name: string
      /** tick counter: the server refreshes key expiry every few ticks */
      n?: number
      pos?: PosIn
      room?: { id: string; after: number; typing?: boolean; claim?: Claim }
    }
  | { op: 'say'; pid: string; name: string; room: string; text: string; claim?: Claim }
  | { op: 'claim'; pid: string; name: string; room: string }
  | { op: 'release'; pid: string; name: string; room: string; claim?: Claim }
  | { op: 'leave'; pid: string; name?: string; room?: string; claim?: Claim; street?: boolean }

export interface TickResponse {
  ok: true
  now: number
  me: { id: string; n: string }
  ghosts?: Ghost[]
  room?: RoomView
}

export interface StatusResponse {
  live: boolean
  reason?: string
  store?: 'redis' | 'memory'
  maxRoom?: number
}
