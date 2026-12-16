import { useSyncExternalStore } from 'react'

/** True on phones/tablets (coarse pointer), or as soon as the screen is touched. */
let touch = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches
const subs = new Set<() => void>()
if (typeof window !== 'undefined') {
  window.addEventListener(
    'touchstart',
    () => {
      if (touch) return
      touch = true
      subs.forEach((f) => f())
    },
    { passive: true, once: true },
  )
}

export function isTouch() {
  return touch
}

export function useIsTouch() {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb)
      return () => subs.delete(cb)
    },
    () => touch,
  )
}
