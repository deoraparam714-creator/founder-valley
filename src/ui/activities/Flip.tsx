import { useEffect, useRef, useState } from 'react'
import { buzz, DecisionFooter, tint } from './kit'
import { Glyph, type GlyphName } from './glyphs'
import type { ActivityEnv, MechanicProps } from './types'

const COLS: Record<number, string> = { 2: 'grid-cols-2', 3: 'grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }

/**
 * Peek, then pick: doors to open (or cards to turn over) that reveal what each option does.
 * Open one to see it; tap the open one again (or "Walk through") to commit. Also the generic fallback.
 */
export function Flip({ env, config, commit, busy, onLean }: MechanicProps<'flip'>) {
  const ids = env.card.options.map((o) => o.id)
  const [open, setOpen] = useState<string[]>([])
  const [pick, setPick] = useState<string | null>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const kbd = useRef(0)
  const doors = config.skin === 'doors'

  useEffect(() => onLean(pick), [pick, onLean])
  useEffect(() => refs.current[0]?.focus({ preventScroll: true }), [])

  const activate = (id: string) => {
    if (busy) return
    if (!open.includes(id)) {
      setOpen((o) => [...o, id])
      setPick(id)
      buzz(8)
    } else if (pick === id) commit(id)
    else setPick(id)
  }

  const onKey = (k: number) => (e: React.KeyboardEvent) => {
    if (busy) return
    const go = (j: number) => refs.current[(j + ids.length) % ids.length]?.focus()
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') go(k + 1)
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') go(k - 1)
    else if (e.key === 'Enter' || e.key === ' ') {
      kbd.current = performance.now()
      activate(ids[k])
    } else return
    e.preventDefault()
  }

  return (
    <div>
      <div className={`grid gap-3 max-sm:gap-2 ${COLS[ids.length] ?? 'grid-cols-2'}`}>
        {ids.map((id, k) => {
          const isOpen = open.includes(id)
          const on = pick === id
          return (
            <button
              key={id}
              ref={(el) => {
                refs.current[k] = el
              }}
              type="button"
              data-flip={id}
              aria-pressed={isOpen}
              aria-label={`${env.num(id)}. ${env.opt(id).label}${isOpen ? `. ${env.opt(id).preview}` : ''}`}
              onClick={(e) => {
                if (e.detail === 0 && performance.now() - kbd.current < 700) return
                activate(id)
              }}
              onKeyDown={onKey(k)}
              className="group flex min-w-0 flex-col items-stretch rounded-2xl p-1 text-left outline-offset-2"
            >
              {doors ? (
                <Door open={isOpen} on={on} n={env.num(id)} glyph={env.glyph(id)} accent={env.accent} reduced={env.reduced} />
              ) : (
                <Card env={env} id={id} open={isOpen} on={on} />
              )}
              {doors && (
                <span className={`mt-2 line-clamp-4 px-0.5 text-center text-[12.5px] leading-snug font-semibold transition-colors ${on ? 'text-cream' : 'text-cream/70'}`}>
                  {env.opt(id).label}
                </span>
              )}
              <span
                className={`mx-auto mt-1.5 rounded-full px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.18em] ${on ? 'text-ink' : 'text-cream/40'}`}
                style={on ? { background: env.accent } : undefined}
              >
                {on ? (env.touch ? 'TAP AGAIN' : 'CLICK AGAIN') : isOpen ? 'SEEN' : doors ? 'OPEN' : 'TURN OVER'}
              </span>
            </button>
          )
        })}
      </div>

      <DecisionFooter
        env={env}
        id={pick}
        ready={!!pick && !busy}
        onCommit={() => pick && commit(pick)}
        label={doors ? 'BEHIND THIS DOOR' : 'ON THE BACK'}
        placeholder={doors ? 'Open a door to see what is behind it.' : 'Turn a card over to see what it does.'}
        commitLabel={doors ? 'Walk through' : 'Go with this'}
      />
    </div>
  )
}

function Door({ open, on, n, glyph, accent, reduced }: { open: boolean; on: boolean; n: number; glyph: GlyphName; accent: string; reduced: boolean }) {
  return (
    <span className="act-3d relative block aspect-[5/8] w-full max-w-[150px] self-center">
      {/* the room behind */}
      <span
        className="absolute inset-0 overflow-hidden rounded-t-[16px] border-[3px]"
        style={{ borderColor: on ? accent : '#3b3256', background: `radial-gradient(120% 80% at 50% 100%, ${accent}, ${tint(accent, 0.35)} 45%, #2a1f45 100%)` }}
      >
        <span className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/40 to-transparent" />
        <span className="absolute inset-0 grid place-items-center text-ink/80">
          <Glyph name={glyph} className="h-10 w-10" strokeWidth={2} />
        </span>
      </span>
      {/* the door itself */}
      <span
        className={`act-door absolute inset-[3px] block rounded-t-[13px] ${open ? 'is-open' : ''}`}
        style={{
          background: 'linear-gradient(160deg, rgba(255,244,230,.22), rgba(255,244,230,.07) 55%, rgba(255,244,230,.12))',
          boxShadow: 'inset 0 0 0 2px rgba(255,244,230,.16), 0 10px 26px -10px rgba(0,0,0,.8)',
          backdropFilter: 'blur(3px)',
          opacity: open && reduced ? 0.15 : 1,
        }}
      >
        <span className="absolute inset-x-[14%] top-[10%] bottom-[48%] rounded-md border border-cream/15" />
        <span className="absolute inset-x-[14%] top-[56%] bottom-[8%] rounded-md border border-cream/15" />
        <span className="absolute top-[45%] right-[10%] h-[18%] w-1.5 rounded-full bg-gold shadow-[0_0_6px_rgba(255,209,102,.6)]" />
        <span className="absolute top-[3%] left-1/2 grid h-6 w-6 -translate-x-1/2 place-items-center rounded-full bg-gold font-mono text-[11px] font-black text-ink">{n}</span>
      </span>
    </span>
  )
}

function Card({ env, id, open, on }: { env: ActivityEnv; id: string; open: boolean; on: boolean }) {
  const o = env.opt(id)
  return (
    <span className="act-3d block w-full">
      <span className={`act-flip grid ${open ? 'is-flipped' : ''}`}>
        <span
          className="act-face flex min-h-[150px] flex-col rounded-2xl border border-cream/15 bg-gradient-to-b from-[#30265a] to-[#1e1736] p-3"
          style={{ gridArea: '1 / 1' }}
        >
          <span className="flex items-center justify-between">
            <span className="font-mono text-[10px] font-bold tracking-[0.18em] text-cream/45">{env.num(id)}</span>
            <span style={{ color: env.accent }}>
              <Glyph name={env.glyph(id)} className="h-6 w-6" />
            </span>
          </span>
          <span className="mt-auto pt-3 text-[13.5px] leading-snug font-semibold">{o.label}</span>
        </span>
        <span
          className="act-face act-face-back flex min-h-[150px] flex-col rounded-2xl p-3 text-ink"
          style={{ gridArea: '1 / 1', background: '#fff4e6', boxShadow: on ? `0 0 0 3px ${env.accent}` : undefined }}
        >
          <span className="flex items-center gap-1.5 font-mono text-[10px] font-bold tracking-[0.16em] text-ink/50">
            <Glyph name={env.glyph(id)} className="h-4 w-4" /> {env.num(id)}
          </span>
          <span className="mt-1.5 text-[13px] leading-snug font-semibold">{o.label}</span>
          <span className="mt-1 text-[12px] leading-snug text-ink/70">{o.preview}</span>
        </span>
      </span>
    </span>
  )
}
