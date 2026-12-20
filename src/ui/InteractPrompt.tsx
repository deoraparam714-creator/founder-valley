import { interact, useInteract } from '../world/interact'
import { useIsTouch } from './touch'

/** "E · Enter Ravi's Chai Point" (keyboard) or a big round button (touch). */
export function InteractPrompt() {
  const target = useInteract((s) => s.target)
  const driving = useInteract((s) => s.driving)
  const touch = useIsTouch()
  if (!target && !driving) return null
  const verb = driving ? 'Get out' : target!.verb
  const label = driving ? '' : target!.label
  if (touch)
    return (
      <button
        data-interact
        onClick={interact}
        className="pointer-events-auto fixed bottom-28 right-4 z-30 flex h-20 w-20 flex-col items-center justify-center rounded-full border border-white/30 bg-amber-400/90 text-center text-[11px] font-semibold leading-tight text-slate-900 shadow-xl active:scale-95"
      >
        <span className="text-[13px]">{verb}</span>
        {label && <span className="mt-0.5 line-clamp-2 px-1 text-[9px] font-medium opacity-80">{label}</span>}
      </button>
    )
  return (
    <div data-interact className="pointer-events-none fixed bottom-24 left-1/2 z-30 -translate-x-1/2">
      <div className="glass flex items-center gap-2 rounded-full px-4 py-2 text-sm text-white">
        <kbd className="rounded-md bg-white/90 px-2 py-0.5 font-mono text-xs font-bold text-slate-900">E</kbd>
        <span className="font-semibold">{verb}</span>
        {label && <span className="opacity-80">{label}</span>}
      </div>
    </div>
  )
}
