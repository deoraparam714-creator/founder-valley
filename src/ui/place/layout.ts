import { useEffect, useRef, useSyncExternalStore } from 'react'

/**
 * sheet:  portrait phone, a bottom sheet with Chat / activity tabs
 * side:   landscape phone, a full-height sheet on the right
 * center: tablet, a centred panel with tabs
 * wide:   laptop / desktop, chat and activity side by side
 */
export type Layout = 'sheet' | 'side' | 'center' | 'wide'

interface View {
  /** layout viewport */
  w: number
  h: number
  /** visual viewport (shrinks when the on-screen keyboard opens) */
  vh: number
  vtop: number
  landscape: boolean
}

let view: View = read()
const subs = new Set<() => void>()

function read(): View {
  if (typeof window === 'undefined') return { w: 1280, h: 720, vh: 720, vtop: 0, landscape: true }
  const vv = window.visualViewport
  const w = window.innerWidth
  const h = window.innerHeight
  // the screen's orientation, not the viewport's: an on-screen keyboard must not flip the layout
  const type = typeof screen !== 'undefined' ? screen.orientation?.type : undefined
  const landscape = type ? type.startsWith('landscape') : w > h
  return { w, h, vh: Math.round(vv?.height ?? h), vtop: Math.round(vv?.offsetTop ?? 0), landscape }
}

function onChange() {
  const next = read()
  if (next.w === view.w && next.h === view.h && next.vh === view.vh && next.vtop === view.vtop && next.landscape === view.landscape) return
  view = next
  subs.forEach((f) => f())
}

function subscribe(cb: () => void) {
  if (!subs.size && typeof window !== 'undefined') {
    window.addEventListener('resize', onChange)
    window.visualViewport?.addEventListener('resize', onChange)
    window.visualViewport?.addEventListener('scroll', onChange)
    screen.orientation?.addEventListener?.('change', onChange)
    onChange()
  }
  subs.add(cb)
  return () => {
    subs.delete(cb)
    if (!subs.size && typeof window !== 'undefined') {
      window.removeEventListener('resize', onChange)
      window.visualViewport?.removeEventListener('resize', onChange)
      window.visualViewport?.removeEventListener('scroll', onChange)
      screen.orientation?.removeEventListener?.('change', onChange)
    }
  }
}

export function useView(): View {
  return useSyncExternalStore(subscribe, () => view)
}

export function layoutFor(v: Pick<View, 'w' | 'h' | 'landscape'>): Layout {
  const shortSide = Math.min(v.w, v.h)
  if (v.landscape && shortSide <= 500) return 'side'
  if (v.w < 768) return 'sheet'
  if (v.w >= 1024 && v.h >= 600) return 'wide'
  return 'center'
}

/** The layout, held steady while you type (an on-screen keyboard resizes the viewport). */
export function useLayout(): { layout: Layout; view: View } {
  const v = useView()
  const last = useRef<Layout | null>(null)
  let layout = layoutFor(v)
  const typing = typeof document !== 'undefined' && document.activeElement?.tagName === 'INPUT'
  if (typing && last.current) layout = last.current
  useEffect(() => {
    last.current = layout
  })
  return { layout, view: v }
}
