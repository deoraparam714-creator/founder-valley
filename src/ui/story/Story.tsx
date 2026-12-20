import { useEffect, useState } from 'react'
import { useNav } from '../../game/nav'
import { PLACES } from '../../game/places'
import { QUESTS, useStory, type StoryCtx } from '../../game/story'
import { useGame } from '../../game/store'
import { DISTRICTS, districtAt } from '../../world/city/plan'
import { player } from '../../world/playerState'
import { MentorPortrait } from '../Mentor'
import { speak, stopSpeaking } from '../voice'

function ctxNow(): StoryCtx {
  const s = useStory.getState()
  const g = useGame.getState()
  return {
    visited: new Set(s.visited),
    districts: new Set(s.districts),
    drove: new Set(s.drove),
    vehicleKind: player.vehicle?.kind ?? null,
    x: player.pos.x,
    z: player.pos.z,
    time: g.life.time,
  }
}

let doneId = 0

/** Story mode bookkeeping: places visited, districts seen, vehicles driven, quest completion, quest waypoints. */
export function StoryTracker() {
  const mode = useGame((s) => s.mode)
  useEffect(() => {
    if (mode !== 'story') return
    // a place opened counts as visited
    const unsub = useGame.subscribe((s, prev) => {
      if (s.place && s.place !== prev.place) {
        const st = useStory.getState()
        if (!st.visited.includes(s.place)) useStory.setState({ visited: [...st.visited, s.place] })
      }
    })
    let lastTarget = ''
    const tick = () => {
      const st = useStory.getState()
      const patch: Partial<ReturnType<typeof useStory.getState>> = {}
      const d = districtAt(player.pos.x, player.pos.z).name
      if (!st.districts.includes(d) && DISTRICTS.some((x) => x.name === d)) patch.districts = [...st.districts, d]
      const k = player.vehicle?.kind
      if (k && !st.drove.includes(k)) patch.drove = [...st.drove, k]
      if (Object.keys(patch).length) useStory.setState(patch)
      const c = ctxNow()
      const step = useStory.getState().step
      const q = QUESTS[step]
      if (!q) return
      if (q.done(c)) {
        useStory.setState({ step: step + 1, justDone: { id: ++doneId, quest: q } })
        lastTarget = ''
      }
      // keep the waypoint on the active quest (unless the player picked their own)
      const nq = QUESTS[useStory.getState().step]
      const t = nq?.target(ctxNow()) ?? null
      const key = t ? `${nq!.id}:${t.label}` : ''
      if (key !== lastTarget) {
        const nav = useNav.getState()
        const mine = nav.waypoint && !nav.waypoint.label.startsWith('★ ')
        if (!mine) nav.setWaypoint(t ? { x: t.x, z: t.z, label: `★ ${t.label}`, place: t.place } : null)
        lastTarget = key
      }
    }
    const id = setInterval(tick, 400)
    tick()
    return () => {
      clearInterval(id)
      unsub()
    }
  }, [mode])
  return null
}

/** Story mode HUD card: the active quest, progress, and a "show me" button. */
export function QuestCard() {
  const step = useStory((s) => s.step)
  const visited = useStory((s) => s.visited.length)
  const districts = useStory((s) => s.districts.length)
  const setWaypoint = useNav((s) => s.setWaypoint)
  const q = QUESTS[step]
  return (
    <div className="glass anim-fade-up pointer-events-auto max-w-md rounded-xl px-3 py-2 text-[12px] leading-snug md:px-4 md:py-2.5 md:text-[13px]" data-quest={q?.id ?? 'done'}>
      <div className="flex flex-wrap items-center gap-x-2">
        <span className="font-mono text-[10px] font-bold tracking-[0.2em] whitespace-nowrap text-gold">
          STORY · {Math.min(step + 1, QUESTS.length)}/{QUESTS.length}
        </span>
        <span className="font-mono text-[10px] whitespace-nowrap text-cream/45">
          {visited}/{PLACES.length} places · {districts}/{DISTRICTS.length} areas
        </span>
      </div>
      {q ? (
        <>
          <div className="mt-0.5 font-display text-[15px] font-bold md:text-[16px]">{q.title}</div>
          <div className="text-cream/80">{q.text}</div>
          {q.target(ctxNow()) && (
            <button
              onClick={() => {
                const t = q.target(ctxNow())!
                setWaypoint({ x: t.x, z: t.z, label: `★ ${t.label}`, place: t.place })
              }}
              className="mt-1.5 rounded-full bg-gold/90 px-3 py-1 text-[11.5px] font-bold text-ink"
            >
              📍 Show me
            </button>
          )}
        </>
      ) : (
        <div className="mt-0.5 text-cream/85">
          <b className="font-display text-[15px]">Bengaluru is yours.</b> Explore every district, drive everything, and chat at every counter. Ready to
          build a company? Start <b>Learn mode</b> from the title screen.
        </div>
      )}
    </div>
  )
}

/** Prof. Meera's line when a quest is done. */
export function QuestDone() {
  const done = useStory((s) => s.justDone)
  const [shown, setShown] = useState<number | null>(null)
  useEffect(() => {
    if (!done) return
    setShown(done.id)
    speak(done.quest.line, 'mentor')
    const t = setTimeout(() => setShown(null), 9000)
    return () => {
      clearTimeout(t)
      stopSpeaking()
    }
  }, [done])
  if (!done || shown !== done.id) return null
  return (
    <div className="anim-slide-in pointer-events-auto absolute right-3 bottom-24 left-3 z-40 md:left-auto md:w-[420px]" data-quest-done={done.quest.id}>
      <div className="glass overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between bg-gold px-4 py-1.5 font-mono text-[10px] font-bold tracking-[0.25em] text-ink">
          <span>✓ DONE · {done.quest.title.toUpperCase()}</span>
          <button onClick={() => setShown(null)} className="opacity-70">
            ✕
          </button>
        </div>
        <div className="flex gap-3 p-4">
          <MentorPortrait size={48} talking />
          <p className="text-[13.5px] leading-relaxed text-cream/85">{done.quest.line}</p>
        </div>
      </div>
    </div>
  )
}
