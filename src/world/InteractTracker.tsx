import { useFrame } from '@react-three/fiber'
import { useEffect } from 'react'
import { PLACE_BY_ID } from '../game/places'
import { useGame } from '../game/store'
import { PLACE_GEO } from './city/plan'
import { interact, setInteractables, typingInField, updateInteract, type Interactable } from './interact'
import { player } from './playerState'

/** The original street's doors are walk-in (Player.tsx); every other place opens with E / the button. */
const WALK_IN = new Set(['coffee', 'cowork', 'vc', 'home'])

const PLACE_ITEMS: Interactable[] = PLACE_GEO.filter((g) => !WALK_IN.has(g.id)).map((g) => {
  const def = PLACE_BY_ID[g.id]
  return {
    id: `place:${g.id}`,
    kind: 'place' as const,
    x: g.x,
    z: g.z,
    r: g.solid ? 2.4 : 4,
    label: def.name,
    verb: def.kind === 'metro' ? 'Take the metro' : 'Enter',
    act: () => {
      player.heading = g.inHeading
      player.vel.set(0, 0, 0)
      player.auto = null
      useGame.getState().openPlace(g.id)
    },
  }
})
setInteractables('places', PLACE_ITEMS)

/** Each frame: what can the founder act on right now? Also binds E / F. */
export function InteractTracker() {
  useFrame(() => {
    const g = useGame.getState()
    const allowed = g.phase === 'street' && !g.place && !player.entering && !g.morning
    updateInteract(player.pos.x, player.pos.z, !!player.vehicle, allowed)
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || typingInField()) return
      if (e.code !== 'KeyE' && e.code !== 'KeyF') return
      const g = useGame.getState()
      if (g.phase !== 'street' || g.place) return
      interact()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  return null
}
