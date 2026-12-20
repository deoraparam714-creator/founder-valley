import { useEffect, useRef, useState } from 'react'
import { DeltaChips, hiddenChips } from './chips'
import { buzz, clamp, DecisionFooter, StepTag, tint, usePointerDrag } from './kit'
import { Glyph, type GlyphName } from './glyphs'
import type { ActivityEnv, MechanicProps } from './types'

/**
 * Swipe deck: each option is a card. Fling right to keep, left to pass (or use the buttons / arrow keys).
 * One keeper is your answer; several keepers → pick one; none → deal again.
 */
export function Swipe({ env, config, commit, busy, onLean }: MechanicProps<'swipe'>) {
  const ids = env.card.options.map((o) => o.id)
  const n = ids.length
  const [i, setI] = useState(0)
  const [verdicts, setVerdicts] = useState<('keep' | 'pass')[]>([])
  const [drag, setDrag] = useState<{ dx: number; dy: number } | null>(null)
  const [fly, setFly] = useState<null | { dir: 1 | -1; dy: number }>(null)
  const [chosen, setChosen] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const dragRef = useRef({ dx: 0, dy: 0 })
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), [])

  const done = i >= n
  const keeps = ids.filter((_, k) => verdicts[k] === 'keep')
  const onlyKeep = done && keeps.length === 1 ? keeps[0] : null
  useEffect(() => {
    if (onlyKeep) setChosen(onlyKeep)
  }, [onlyKeep])
  useEffect(() => onLean(chosen), [chosen, onLean])
  useEffect(() => root.current?.focus({ preventScroll: true }), [])

  const decide = (dir: 1 | -1) => {
    if (busy || done || fly) return
    setFly({ dir, dy: dragRef.current.dy })
    buzz(dir > 0 ? 10 : 6)
    timers.current.push(
      window.setTimeout(
        () => {
          setVerdicts((v) => [...v, dir > 0 ? 'keep' : 'pass'])
          setI((x) => x + 1)
          setFly(null)
          setDrag(null)
          dragRef.current = { dx: 0, dy: 0 }
        },
        env.reduced ? 0 : 270,
      ),
    )
  }
  const undo = () => {
    if (busy || fly || i === 0) return
    setI((x) => x - 1)
    setVerdicts((v) => v.slice(0, -1))
    setChosen(null)
  }
  const redeal = () => {
    setI(0)
    setVerdicts([])
    setChosen(null)
  }

  const sw = usePointerDrag({
    onStart: () => {
      if (busy || done || fly) return false
      dragRef.current = { dx: 0, dy: 0 }
      setDrag({ dx: 0, dy: 0 })
    },
    onMove: (p) => {
      dragRef.current = { dx: p.dx, dy: p.dy }
      setDrag({ dx: p.dx, dy: p.dy })
    },
    onEnd: (p, cancelled) => {
      const { dx } = dragRef.current
      if (!cancelled && (Math.abs(dx) > 90 || (Math.abs(p.vx) > 0.5 && Math.abs(dx) > 28))) decide(dx > 0 ? 1 : -1)
      else {
        setDrag(null)
        dragRef.current = { dx: 0, dy: 0 }
      }
    },
  })

  const onKey = (e: React.KeyboardEvent) => {
    if (busy || (e.target as HTMLElement) !== root.current) return
    if (e.key === 'ArrowLeft') decide(-1)
    else if (e.key === 'ArrowRight') decide(1)
    else if (e.key === 'Backspace' || e.key === 'z') undo()
    else if (e.key === 'Enter' && chosen) commit(chosen)
    else return
    e.preventDefault()
  }

  const dx = fly ? fly.dir * 200 : (drag?.dx ?? 0)

  return (
    <div ref={root} tabIndex={0} onKeyDown={onKey} aria-label="Swipe deck" data-swipe-deck className="rounded-2xl outline-none">
      <div className="mb-2.5 flex items-center justify-between">
        <StepTag>{done ? 'DECK DONE' : `CARD ${i + 1} OF ${n}`}</StepTag>
        <span className="flex items-center gap-1.5" aria-hidden>
          {ids.map((id, k) => (
            <span
              key={id}
              className={`h-2 rounded-full transition-all ${k === i ? 'w-5' : 'w-2'} ${verdicts[k] === 'keep' ? 'bg-good' : verdicts[k] === 'pass' ? 'bg-bad/70' : k === i ? '' : 'bg-cream/20'}`}
              style={k === i && !verdicts[k] ? { background: env.accent } : undefined}
            />
          ))}
        </span>
      </div>

      {!done ? (
        <>
          <div className="relative grid px-1 py-1">
            {ids.map((id, k) => {
              const depth = k - i
              if (depth < 0) return <div key={id} aria-hidden style={{ gridArea: '1 / 1', visibility: 'hidden' }}><Face env={env} id={id} skin={config.skin} /></div>
              const top = depth === 0
              let transform = `translateY(${depth * 10}px) scale(${1 - depth * 0.045})`
              let transition = env.reduced ? 'none' : 'transform .32s cubic-bezier(.2,1.25,.4,1), opacity .25s'
              if (top && fly) {
                transform = `translate(${fly.dir * 135}%, ${fly.dy * 0.3 + 26}px) rotate(${fly.dir * 26}deg)`
                transition = env.reduced ? 'none' : 'transform .27s ease-in, opacity .27s ease-in'
              } else if (top && drag) {
                transform = `translate(${drag.dx}px, ${drag.dy * 0.18}px) rotate(${drag.dx / 16}deg)`
                transition = 'none'
              }
              return (
                <div
                  key={id}
                  data-swipe-card={top ? id : undefined}
                  onPointerDown={top ? sw.onPointerDown : undefined}
                  className={`relative ${top ? 'act-pan-y cursor-grab active:cursor-grabbing' : 'pointer-events-none'}`}
                  style={{ gridArea: '1 / 1', zIndex: 10 - depth, transform, transition, opacity: depth > 2 || (top && fly) ? (top && fly ? 0.2 : 0) : 1 }}
                  aria-hidden={!top}
                >
                  <Face env={env} id={id} skin={config.skin} dim={depth > 0} />
                  {top && (
                    <>
                      <Stamp side="keep" o={clamp(dx / 80, 0, 1)} />
                      <Stamp side="pass" o={clamp(-dx / 80, 0, 1)} />
                    </>
                  )}
                </div>
              )
            })}
          </div>
          <div className="mt-4 flex items-center justify-center gap-5">
            <RoundBtn kind="pass" onClick={() => decide(-1)} label="Pass" />
            <button
              type="button"
              data-swipe="undo"
              onClick={undo}
              disabled={i === 0 || busy}
              aria-label="Undo"
              className="grid h-11 w-11 place-items-center rounded-full border border-cream/20 text-cream/60 hover:bg-cream/10 disabled:opacity-25"
            >
              <Glyph name="undo" className="h-5 w-5" />
            </button>
            <RoundBtn kind="keep" onClick={() => decide(1)} label="Keep" />
          </div>
        </>
      ) : keeps.length === 0 ? (
        <div className="act-pop rounded-2xl border border-dashed border-cream/20 p-5 text-center">
          <div className="font-display text-[18px] font-bold">You passed on every one.</div>
          <p className="mt-1 text-[13px] text-cream/55">Something has to give. Look again.</p>
          <button
            type="button"
            data-redeal
            onClick={redeal}
            className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl border border-cream/20 px-4 py-2 text-[13.5px] font-semibold hover:bg-cream/10"
          >
            <Glyph name="undo" className="h-4 w-4" /> Deal again
          </button>
        </div>
      ) : (
        <div className="act-pop">
          <div className="mb-2 font-mono text-[10px] font-bold tracking-[0.2em] text-cream/50">
            {keeps.length === 1 ? 'ONE KEEPER' : `YOU KEPT ${keeps.length}. WHICH ONE?`}
          </div>
          <div className={`grid gap-2 ${keeps.length > 1 ? 'sm:grid-cols-2' : ''}`}>
            {keeps.map((id) => (
              <button
                key={id}
                type="button"
                data-keep={id}
                aria-pressed={chosen === id}
                onClick={() => !busy && setChosen(id)}
                className={`flex min-h-12 items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left text-[13.5px] leading-snug font-semibold transition-colors ${
                  chosen === id ? 'border-transparent bg-cream text-ink' : 'border-cream/15 bg-cream/[0.04] hover:bg-cream/10'
                }`}
              >
                <Glyph name={env.glyph(id)} className="h-5 w-5 shrink-0" />
                {env.opt(id).label}
              </button>
            ))}
          </div>
          <button type="button" onClick={redeal} className="mt-2 text-[12px] text-cream/45 underline underline-offset-2 hover:text-cream">
            Start the deck over
          </button>
        </div>
      )}

      <DecisionFooter
        env={env}
        id={chosen}
        ready={!!chosen && !busy}
        onCommit={() => chosen && commit(chosen)}
        placeholder={done ? 'Pick one of your keepers.' : 'Swipe every card. Keep what you would actually do.'}
      />
    </div>
  )
}

function Stamp({ side, o }: { side: 'keep' | 'pass'; o: number }) {
  return (
    <span
      className={`pointer-events-none absolute top-5 rounded-lg border-[3px] px-2.5 py-0.5 font-mono text-[18px] font-black tracking-[0.16em] ${
        side === 'keep' ? 'left-5 -rotate-12 border-good text-good' : 'right-5 rotate-12 border-bad text-bad'
      }`}
      style={{ opacity: o, background: 'rgba(27,21,48,.55)' }}
    >
      {side === 'keep' ? 'KEEP' : 'PASS'}
    </span>
  )
}

function RoundBtn({ kind, onClick, label }: { kind: 'keep' | 'pass'; onClick: () => void; label: string }) {
  return (
    <button
      type="button"
      data-swipe={kind}
      onClick={onClick}
      aria-label={label}
      className={`grid h-14 w-14 place-items-center rounded-full border-2 transition-transform active:scale-90 ${
        kind === 'keep' ? 'border-good/60 text-good hover:bg-good/10' : 'border-bad/55 text-bad hover:bg-bad/10'
      }`}
    >
      <Glyph name={kind === 'keep' ? 'check' : 'cross'} className="h-6 w-6" strokeWidth={2.6} />
    </button>
  )
}

function Face({ env, id, skin, dim = false }: { env: ActivityEnv; id: string; skin: 'candidate' | 'slide' | 'card'; dim?: boolean }) {
  const o = env.opt(id)
  return (
    <div
      className={`rounded-2xl border border-cream/15 bg-gradient-to-b from-[#30265a] to-[#1e1736] p-4 shadow-[0_22px_44px_-20px_rgba(0,0,0,0.85)] select-none compact:p-3.5 ${dim ? 'brightness-75' : ''}`}
    >
      {skin === 'slide' ? (
        <SlideArt glyph={env.glyph(id)} accent={env.accent} n={env.num(id)} />
      ) : (
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-full" style={{ background: tint(env.accent, 0.16), color: env.accent }}>
            <Glyph name={env.glyph(id)} className="h-6 w-6" />
          </span>
          <span className="font-mono text-[10px] font-bold tracking-[0.2em] text-cream/45">OPTION {env.num(id)}</span>
        </div>
      )}
      <div className="mt-3 font-display text-[19px] leading-snug font-bold compact:text-[17px]">{o.label}</div>
      <p className="mt-1.5 text-[13px] leading-snug text-cream/65">{o.preview}</p>
      <div className="mt-3">
        <DeltaChips delta={env.delta(id)} extra={hiddenChips(o)} size="sm" />
      </div>
    </div>
  )
}

function SlideArt({ glyph, accent, n }: { glyph: GlyphName; accent: string; n: number }) {
  return (
    <div className="relative grid aspect-[16/7] place-items-center overflow-hidden rounded-xl border border-cream/10 bg-[#0f0b1c]">
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: 'linear-gradient(#fff4e6 1px, transparent 1px), linear-gradient(90deg, #fff4e6 1px, transparent 1px)', backgroundSize: '22px 22px' }}
      />
      <span className="absolute top-2 left-3 h-1.5 w-16 rounded-full bg-cream/20" />
      <span className="absolute top-2 right-3 font-mono text-[9px] font-bold text-cream/35">SLIDE · OPTION {n}</span>
      <span style={{ color: accent }}>
        <Glyph name={glyph} className="h-20 w-36 compact:h-16" strokeWidth={1.3} />
      </span>
    </div>
  )
}
