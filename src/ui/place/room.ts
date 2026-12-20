/** What the place panel needs to know about the live room, derived once for header and chat. */
import type { PlaceDef } from '../../game/places'
import { liveChatOn, useLive } from '../../live/client'
import type { Person } from '../../live/protocol'

export interface RoomInfo {
  /** live play is on and you're in this room's chat (not "AI keepers only", not a full room) */
  chatLive: boolean
  full: boolean
  status: 'checking' | 'on' | 'off'
  aiOnly: boolean
  meId: string | null
  keeper: { id: string; n: string } | null
  iAmKeeper: boolean
  /** a live player (not you) runs the counter */
  liveKeeper: { id: string; n: string } | null
  /** everyone else here */
  others: Person[]
  canRun: boolean
}

export function useRoom(place: PlaceDef): RoomInfo {
  const live = useLive()
  const inRoom = liveChatOn(live) && live.roomId === place.id
  const full = inRoom && !!live.room?.full
  const chatLive = inRoom && !full
  const meId = live.me?.id ?? null
  const keeper = chatLive ? (live.room?.keeper ?? null) : null
  const iAmKeeper = !!keeper && keeper.id === meId
  const liveKeeper = keeper && !iAmKeeper ? keeper : null
  const others = chatLive ? (live.room?.here ?? []).filter((p) => p.id !== meId) : []
  return {
    chatLive,
    full,
    status: live.status,
    aiOnly: live.aiOnly,
    meId,
    keeper,
    iAmKeeper,
    liveKeeper,
    others,
    canRun: chatLive && place.counter && !keeper && !!live.room,
  }
}

/** "Asha #3FA" → "AS" */
export function initials(name: string) {
  const clean = name.replace(/\s#\w+$/, '').trim()
  const parts = clean.split(/\s+/).filter((w) => !/^(mr|mrs|ms|dr|prof)\.?$/i.test(w))
  const a = [...(parts[0] ?? '?')][0] ?? '?'
  const b = parts.length > 1 ? ([...parts[parts.length - 1]][0] ?? '') : ([...(parts[0] ?? '')][1] ?? '')
  return (a + b).toUpperCase()
}

const HUES = ['#ff8a5b', '#4fd1c5', '#ffd166', '#9f7aea', '#63b3ed', '#f6ad55', '#ff8fab', '#7ee2a8']
export function colorFor(id: string) {
  let h = 0
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0
  return HUES[Math.abs(h) % HUES.length]
}
