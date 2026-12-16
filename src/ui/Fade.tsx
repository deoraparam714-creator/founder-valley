import { useEffect, useState } from 'react'
import { useGame } from '../game/store'
import { useFx } from '../world/Player'

/** Black dip for door transitions and phase changes. */
export function Fade() {
  const fade = useFx((s) => s.fade)
  const transition = useGame((s) => s.transition)
  const [flash, setFlash] = useState(false)
  useEffect(() => {
    if (transition === 0) return
    setFlash(true)
    const t = setTimeout(() => setFlash(false), 80)
    return () => clearTimeout(t)
  }, [transition])
  const on = fade || flash
  return (
    <div
      className="pointer-events-none absolute inset-0 z-50 bg-ink"
      style={{ opacity: on ? 1 : 0, transition: on ? 'opacity 380ms ease-in' : 'opacity 520ms ease-out' }}
    />
  )
}
