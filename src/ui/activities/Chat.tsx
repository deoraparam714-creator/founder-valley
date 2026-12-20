import { useEffect, useRef, useState } from 'react'
import { DeltaChips, hiddenChips } from './chips'
import { buzz, tint } from './kit'
import { Glyph } from './glyphs'
import type { MechanicProps } from './types'

/**
 * Chat: a phone thread. Tap a reply (the options), watch it type into the box with what it will do,
 * then send it. Sending is the decision: delivered, read, and the outcome follows.
 */
export function Chat({ env, commit, busy, onLean }: MechanicProps<'chat'>) {
  const ids = env.card.options.map((o) => o.id)
  const [draft, setDraft] = useState<string | null>(null)
  const [typed, setTyped] = useState(0)
  const [sent, setSent] = useState<null | { id: string; ticks: 0 | 1 | 2; typing: boolean }>(null)
  const replyRefs = useRef<(HTMLButtonElement | null)[]>([])
  const timers = useRef<number[]>([])
  const thread = useRef<HTMLDivElement>(null)
  useEffect(() => () => timers.current.forEach((t) => clearTimeout(t)), [])
  useEffect(() => onLean(sent?.id ?? draft), [draft, sent, onLean])
  useEffect(() => replyRefs.current[0]?.focus({ preventScroll: true }), [])

  const full = draft ? env.opt(draft).label : ''
  useEffect(() => {
    if (!draft) return
    if (env.reduced) {
      setTyped(full.length)
      return
    }
    setTyped(0)
    const id = window.setInterval(() => {
      setTyped((n) => {
        if (n >= full.length) {
          clearInterval(id)
          return n
        }
        return Math.min(full.length, n + 2)
      })
    }, 18)
    return () => clearInterval(id)
  }, [draft, full, env.reduced])

  const pickReply = (id: string) => {
    if (busy || sent) return
    setDraft(id)
    buzz(5)
  }
  const send = () => {
    if (!draft || sent || busy) return
    const id = draft
    setTyped(full.length)
    setSent({ id, ticks: 0, typing: false })
    buzz(12)
    const at = (ms: number, fn: () => void) => timers.current.push(window.setTimeout(fn, env.reduced ? Math.min(ms, 200) : ms))
    at(260, () => setSent((s) => s && { ...s, ticks: 1 }))
    at(620, () => setSent((s) => s && { ...s, ticks: 2 }))
    at(900, () => setSent((s) => s && { ...s, typing: true }))
    at(1500, () => commit(id, { seal: false }))
  }
  useEffect(() => {
    thread.current?.scrollTo({ top: thread.current.scrollHeight, behavior: env.reduced ? 'auto' : 'smooth' })
  }, [sent, env.reduced])

  const onReplyKey = (k: number) => (e: React.KeyboardEvent) => {
    if (busy || sent) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
      const j = (k + 1) % ids.length
      pickReply(ids[j])
      replyRefs.current[j]?.focus()
    } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
      const j = (k + ids.length - 1) % ids.length
      pickReply(ids[j])
      replyRefs.current[j]?.focus()
    } else if (e.key === 'Enter') {
      if (draft === ids[k]) send()
      else pickReply(ids[k])
    } else return
    e.preventDefault()
  }

  const o = draft ? env.opt(draft) : null
  return (
    <div className="mx-auto w-full max-w-[440px]">
      <div className="rounded-[30px] border border-cream/15 bg-[#0d0a18] p-1.5 shadow-[0_30px_60px_-24px_rgba(0,0,0,0.9)]">
        <div className="overflow-hidden rounded-[25px] bg-gradient-to-b from-[#211a3b] to-[#16112a]">
          {/* header */}
          <div className="flex items-center gap-2.5 border-b border-cream/8 bg-ink/40 px-3 py-2.5">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full" style={{ background: tint(env.accent, 0.2), color: env.accent }}>
              <Glyph name="person" className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1 leading-tight">
              <span className="block truncate text-[13.5px] font-semibold">{env.card.kicker}</span>
              <span className={`block text-[11px] ${sent?.typing ? '' : 'text-good'}`} style={sent?.typing ? { color: env.accent } : undefined}>
                {sent?.typing ? 'typing…' : sent?.ticks === 2 ? 'seen just now' : 'online'}
              </span>
            </span>
            <Glyph name="phone" className="h-4 w-4 text-cream/40" />
          </div>

          {/* thread */}
          <div ref={thread} className="max-h-[200px] min-h-[96px] space-y-2 overflow-y-auto px-3 py-3">
            <div className="mx-auto w-max rounded-full bg-cream/8 px-2.5 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.18em] text-cream/45">TODAY</div>
            <div className="max-w-[85%] rounded-2xl rounded-bl-md bg-cream/10 px-3 py-2 text-[13px] leading-snug text-cream/80">
              <span className="font-mono text-[9.5px] font-bold tracking-[0.16em] text-cream/45">RE: </span>
              {env.card.title}
            </div>
            {sent && (
              <div className="act-send flex justify-end">
                <div className="max-w-[85%] rounded-2xl rounded-br-md px-3 py-2 text-[13.5px] leading-snug font-medium text-ink" style={{ background: env.accent }}>
                  {env.opt(sent.id).label}
                  <span className="mt-0.5 flex justify-end gap-0.5 font-mono text-[10px] text-ink/60" aria-label={sent.ticks === 2 ? 'Read' : sent.ticks === 1 ? 'Delivered' : 'Sending'}>
                    {sent.ticks === 0 ? '…' : sent.ticks === 1 ? '✓' : <span className="text-[#1f5fbf]">✓✓</span>}
                  </span>
                </div>
              </div>
            )}
            {sent?.typing && (
              <div className="act-pop flex w-max items-center gap-1 rounded-2xl rounded-bl-md bg-cream/10 px-3 py-2.5" aria-label="Typing">
                {[0, 1, 2].map((i) => (
                  <span key={i} className="act-dot h-1.5 w-1.5 rounded-full bg-cream/70" style={{ animationDelay: `${i * 150}ms` }} />
                ))}
              </div>
            )}
          </div>

          {/* quick replies */}
          {!sent && (
            <div role="radiogroup" aria-label="Your reply" className="space-y-1.5 border-t border-cream/8 px-2.5 pt-2.5">
              {ids.map((id, k) => {
                const on = draft === id
                return (
                  <button
                    key={id}
                    ref={(el) => {
                      replyRefs.current[k] = el
                    }}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    tabIndex={on || (!draft && k === 0) ? 0 : -1}
                    data-reply={id}
                    onClick={() => pickReply(id)}
                    onKeyDown={onReplyKey(k)}
                    className={`flex min-h-11 w-full items-start gap-2 rounded-2xl border px-3 py-2 text-left text-[13px] leading-snug transition-colors ${
                      on ? 'border-transparent text-ink' : 'border-cream/15 text-cream/85 hover:bg-cream/[0.07]'
                    }`}
                    style={on ? { background: '#fff4e6' } : undefined}
                  >
                    <span className={`mt-px font-mono text-[11px] font-bold ${on ? 'text-ink/50' : 'text-cream/40'}`}>{env.num(id)}</span>
                    <span className="min-w-0 flex-1">{env.opt(id).label}</span>
                  </button>
                )
              })}
            </div>
          )}

          {/* what this reply does */}
          {o && !sent && (
            <div key={o.id} className="act-pop mx-2.5 mt-2 rounded-xl border border-cream/10 bg-ink/50 px-2.5 py-2">
              <div className="text-[11.5px] leading-snug text-cream/60">{o.preview}</div>
              <div className="mt-1.5">
                <DeltaChips delta={env.delta(o.id)} extra={hiddenChips(o)} size="sm" />
              </div>
            </div>
          )}

          {/* composer */}
          <div className="flex items-end gap-2 p-2.5">
            <div className="min-h-11 min-w-0 flex-1 rounded-[20px] border border-cream/12 bg-ink/60 px-3.5 py-2.5 text-[13.5px] leading-snug" aria-live="polite">
              {sent ? (
                <span className="text-cream/35">Sent.</span>
              ) : draft ? (
                <span className={typed < full.length ? 'caret' : ''}>{full.slice(0, typed)}</span>
              ) : (
                <span className="text-cream/35">Pick a reply above…</span>
              )}
            </div>
            <button
              type="button"
              data-send
              data-activity-commit
              onClick={send}
              disabled={!draft || !!sent || busy}
              aria-label="Send"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full text-ink transition-transform enabled:hover:scale-105 enabled:active:scale-95 disabled:opacity-30"
              style={{ background: env.accent }}
            >
              <Glyph name="send" className="h-5 w-5" strokeWidth={2.2} />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
