import { useEffect, useState } from 'react'
import { useGame } from '../game/store'

/** A short message above the go-to bar: closed doors, nudges. */
export function Toast() {
  const toast = useGame((s) => s.toast)
  const [shown, setShown] = useState<typeof toast>(null)
  useEffect(() => {
    if (!toast) return
    setShown(toast)
    const t = setTimeout(() => setShown(null), 3200)
    return () => clearTimeout(t)
  }, [toast])
  if (!shown) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-32 z-30 flex justify-center px-4 md:bottom-36">
      <div key={shown.id} data-toast className="glass anim-fade-up rounded-xl px-4 py-2.5 text-center text-[13.5px] font-semibold text-cream">
        {shown.text}
      </div>
    </div>
  )
}
