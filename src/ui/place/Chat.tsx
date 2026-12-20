/**
 * The conversation at a place: your private chat with the AI keeper, merged with the live room
 * (a player running the counter, other visitors, system lines), quick replies and the composer.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import type { PlaceDef } from '../../game/places'
import { useGame } from '../../game/store'
import { clearNote, say, setAiOnly, setMuted, toLocal, typing, useLive } from '../../live/client'
import { LIVE } from '../../live/protocol'
import { isTouch } from '../touch'
import { Icon } from './icons'
import { keeperChips, visitorChips } from './kinds'
import { colorFor, initials, type RoomInfo } from './room'
import { askKeeper, bumpUnread, coverKeeper, markUsed, useVisit } from './visit'

type Item =
  | { key: string; t: number; kind: 'ai'; text: string; cover?: string }
  | { key: string; t: number; kind: 'me'; text: string; room: boolean; asKeeper?: boolean; state?: 'sending' | 'failed'; error?: string }
  | { key: string; t: number; kind: 'keeper' | 'visitor'; text: string; from: string; name: string }
  | { key: string; t: number; kind: 'system'; text: string }

interface Outbox {
  key: string
  t: number
  text: string
  state: 'sending' | 'failed'
  error?: string
}

export function ChatPane({ place, room, active }: { place: PlaceDef; room: RoomInfo; active: boolean }) {
  const lines = useVisit((s) => s.lines)
  const thinking = useVisit((s) => s.thinking)
  const used = useVisit((s) => s.used)
  const msgs = useLive((s) => s.msgs)
  const mutes = useLive((s) => s.mutes)
  const note = useLive((s) => s.note)
  const maxRoom = useLive((s) => s.maxRoom)
  const close = useGame((s) => s.closePlace)
  const [draft, setDraft] = useState('')
  const [toRoom, setToRoom] = useState(false)
  const [outbox, setOutbox] = useState<Outbox[]>([])
  const scroller = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const stick = useRef(true)

  const { chatLive, iAmKeeper, liveKeeper, others, meId } = room
  const target: 'room' | 'keeper' = iAmKeeper || liveKeeper ? 'room' : chatLive && others.length && toRoom ? 'room' : 'keeper'
  const keeperName = place.keeper.name

  // ── the thread
  const items = useMemo(() => {
    const out: Item[] = []
    for (const l of lines)
      out.push(l.who === 'me' ? { key: l.key, t: l.at, kind: 'me', text: l.text, room: false } : { key: l.key, t: l.at, kind: 'ai', text: l.text, cover: l.cover })
    let hidden = 0
    for (const m of msgs) {
      const t = toLocal(m.at)
      if (m.r === 's') out.push({ key: m.id, t, kind: 'system', text: m.text })
      else if (m.from === meId) out.push({ key: m.id, t, kind: 'me', text: m.text, room: true, asKeeper: m.r === 'k' })
      else if (mutes.includes(m.from)) hidden++
      else out.push({ key: m.id, t, kind: m.r === 'k' ? 'keeper' : 'visitor', text: m.text, from: m.from, name: m.n })
    }
    for (const o of outbox) out.push({ key: o.key, t: o.t, kind: 'me', text: o.text, room: true, state: o.state, error: o.error })
    out.sort((a, b) => a.t - b.t)
    return { list: out, hidden }
  }, [lines, msgs, mutes, outbox, meId])

  // new room messages while you look at the activity tab
  const seen = useRef(msgs.length)
  useEffect(() => {
    if (msgs.length > seen.current && msgs.slice(seen.current).some((m) => m.from !== meId)) bumpUnread()
    seen.current = msgs.length
  }, [msgs, meId])

  // keep the newest line in view (unless you scrolled up to read)
  useEffect(() => {
    const el = scroller.current
    if (el && stick.current) el.scrollTop = el.scrollHeight
  }, [items, thinking, active])
  const onScroll = () => {
    const el = scroller.current
    if (el) stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 60
  }

  // notes ("Asha got to the counter first") fade after a few seconds
  useEffect(() => {
    if (!note) return
    const t = setTimeout(clearNote, 6000)
    return () => clearTimeout(t)
  }, [note])

  // desktop: ready to type; phones: don't pop the keyboard uninvited
  useEffect(() => {
    if (!isTouch()) input.current?.focus({ preventScroll: true })
  }, [])

  // the live keeper hasn't answered you in a while: the AI keeper covers, once per question, labelled
  const covered = useRef<string | null>(null)
  const coverId = liveKeeper?.id
  const coverName = liveKeeper?.n
  useEffect(() => {
    if (!coverId) return
    const t = setInterval(() => {
      const s = useLive.getState()
      const me = s.me?.id
      const mine = s.msgs.filter((m) => m.from === me && m.r !== 's')
      const last = mine[mine.length - 1]
      if (!last || covered.current === last.id) return
      if (s.msgs.some((m) => m.r === 'k' && m.from !== me && m.at > last.at)) return
      if (Date.now() - toLocal(last.at) < LIVE.COVER_MS) return
      covered.current = last.id
      const ctx = s.msgs.filter((m) => m.r !== 's' && (m.from === me || m.r === 'k')).map((m) => ({ who: m.from === me ? ('me' as const) : ('keeper' as const), text: m.text }))
      void coverKeeper(ctx, `covering while ${coverName} is busy`)
    }, 2000)
    return () => clearInterval(t)
  }, [coverId, coverName])

  const send = async (raw: string) => {
    const text = raw.trim()
    if (!text) return
    stick.current = true
    if (target === 'keeper') {
      askKeeper(text)
      return
    }
    const key = `o${Date.now()}${Math.random().toString(36).slice(2, 6)}`
    setOutbox((o) => [...o, { key, t: Date.now(), text, state: 'sending' }])
    const r = await say(text)
    setOutbox((o) => (r.ok ? o.filter((x) => x.key !== key) : o.map((x) => (x.key === key ? { ...x, state: 'failed', error: r.error } : x))))
  }

  const submit = () => {
    const t = draft
    setDraft('')
    void send(t)
  }

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    // typing must not walk the founder around (the game listens for WASD / E on window)
    e.stopPropagation()
    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      submit()
    } else if (e.key === 'Escape') {
      e.preventDefault()
      if (draft) input.current?.blur()
      else close()
    }
  }

  const chips = (iAmKeeper ? keeperChips(place) : visitorChips(place)).filter((c) => !used.includes(c))
  const typers = others.filter((p) => p.ty).map((p) => p.n.replace(/\s#\w+$/, ''))
  const placeholder = iAmKeeper ? 'Reply to your customers…' : liveKeeper ? `Message ${liveKeeper.n.replace(/\s#\w+$/, '')} and everyone here…` : target === 'room' ? 'Message everyone here…' : `Say something to ${keeperName}…`

  let lastSender = ''
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div ref={scroller} onScroll={onScroll} className="thin-scroll min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3" role="log" aria-live="polite" aria-label="Chat" data-chat-log>
        {iAmKeeper && (
          <div className="mb-3 rounded-xl border border-gold/30 bg-gold/10 px-3 py-2 text-[12.5px] leading-snug text-gold" data-keeper-banner>
            You're running the counter. Visitors here talk to you now, and the AI keeper stays quiet.
          </div>
        )}
        {room.full && (
          <div className="mb-3 rounded-xl border border-cream/15 bg-cream/[0.05] px-3 py-2 text-[12.5px] leading-snug text-cream/70">
            It's packed here ({maxRoom} players). You're chatting with the AI keeper for now.
          </div>
        )}
        {note && (
          <div key={note.id} className="anim-fade-up mb-3 rounded-xl border border-teal/30 bg-teal/10 px-3 py-2 text-[12.5px] text-teal" data-live-note>
            {note.text}
          </div>
        )}
        <div className="space-y-1.5">
          {items.list.map((it) => {
            const sender = it.kind === 'ai' ? 'ai' : it.kind === 'me' ? 'me' : it.kind === 'system' ? `s${it.key}` : it.from
            const first = sender !== lastSender
            lastSender = sender
            return <Bubble key={it.key} it={it} first={first} place={place} />
          })}
          {thinking && (target === 'keeper' || liveKeeper) && (
            <div className="bubble-in flex items-end gap-2" data-typing="ai">
              <Avatar label={initials(keeperName)} color={place.color} />
              <div className="rounded-2xl rounded-bl-md bg-cream px-3.5 py-3 text-ink/60">
                <span className="flex gap-1">
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                  <span className="typing-dot" />
                </span>
              </div>
            </div>
          )}
        </div>
        {items.hidden > 0 && <div className="mt-2 text-center text-[11px] text-cream/35">{items.hidden} message{items.hidden > 1 ? 's' : ''} from muted players hidden</div>}
        {typers.length > 0 && (
          <div className="mt-2 flex items-center gap-2 text-[12px] text-cream/50" data-typing="live">
            <span className="flex gap-0.5 text-cream/50">
              <span className="typing-dot !h-1 !w-1" />
              <span className="typing-dot !h-1 !w-1" />
              <span className="typing-dot !h-1 !w-1" />
            </span>
            {typers.slice(0, 2).join(' and ')}
            {typers.length > 2 ? ` and ${typers.length - 2} more` : ''} {typers.length > 1 ? 'are' : 'is'} typing
          </div>
        )}
      </div>

      {/* quick replies */}
      {chips.length > 0 && (
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-4 pb-2">
          {chips.map((c) => (
            <button
              key={c}
              type="button"
              data-chip={c}
              onClick={() => {
                markUsed(c)
                void send(c)
              }}
              className="shrink-0 rounded-full border border-cream/15 bg-cream/[0.05] px-3 py-1.5 text-[12.5px] whitespace-nowrap text-cream/85 transition-colors hover:border-cream/35 hover:bg-cream/10 active:scale-[0.97]"
            >
              {c}
            </button>
          ))}
        </div>
      )}

      {/* who you're talking to, when there's a choice */}
      {chatLive && !iAmKeeper && !liveKeeper && others.length > 0 && (
        <div className="flex items-center gap-2 px-4 pb-2 text-[11.5px] text-cream/55" role="radiogroup" aria-label="Send to">
          <span>To:</span>
          {(['keeper', 'room'] as const).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={target === k}
              data-to={k}
              onClick={() => setToRoom(k === 'room')}
              className={`rounded-full px-2.5 py-1 font-semibold ${target === k ? 'bg-cream text-ink' : 'border border-cream/15 text-cream/70'}`}
            >
              {k === 'keeper' ? `${keeperName} (AI)` : `Everyone here (${others.length + 1})`}
            </button>
          ))}
        </div>
      )}

      {/* composer */}
      <div className="px-3 pb-2">
        <div className="flex items-center gap-2 rounded-2xl border border-cream/15 bg-ink/60 py-1 pr-1 pl-3.5 focus-within:border-cream/35">
          <input
            ref={input}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value)
              if (target === 'room') typing()
            }}
            onKeyDown={onKey}
            maxLength={LIVE.MSG_MAX}
            placeholder={placeholder}
            aria-label={placeholder}
            enterKeyHint="send"
            autoComplete="off"
            autoCorrect="on"
            spellCheck
            data-chat-input
            className="min-w-0 flex-1 bg-transparent py-2 text-[16px] text-cream outline-none placeholder:text-cream/35 focus-visible:outline-none md:text-[14.5px]"
          />
          {draft.length > LIVE.MSG_MAX - 40 && <span className="font-mono text-[10.5px] text-cream/40">{LIVE.MSG_MAX - draft.length}</span>}
          <button
            type="button"
            onClick={submit}
            disabled={!draft.trim()}
            aria-label="Send"
            data-chat-send
            className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-coral text-ink transition-all hover:bg-peach disabled:bg-cream/10 disabled:text-cream/30"
          >
            <Icon name="send" className="h-[18px] w-[18px]" strokeWidth={2.4} />
          </button>
        </div>
      </div>

      {/* public-chat notice and the setting */}
      <Footer room={room} />
    </div>
  )
}

function Footer({ room }: { room: RoomInfo }) {
  const aiOnly = useLive((s) => s.aiOnly)
  if (room.status === 'checking') return <div className="h-3" />
  if (room.status === 'off')
    return <div className="px-4 pb-3 text-[11px] text-cream/35">Live play is off on this server, so the AI keeper is here.</div>
  return (
    <div className="flex items-center justify-between gap-3 px-4 pb-3">
      <span className="text-[11px] leading-snug text-cream/45" data-live-notice>
        {aiOnly ? 'Only AI keepers. Other players can’t see or reach you here.' : 'Live chat is public to players at this place. Be kind.'}
      </span>
      <label className="flex shrink-0 cursor-pointer items-center gap-2 text-[11px] text-cream/60">
        AI keepers only
        <button
          type="button"
          role="switch"
          aria-checked={aiOnly}
          aria-label="AI keepers only"
          data-ai-only
          onClick={() => setAiOnly(!aiOnly)}
          className={`relative h-5 w-9 rounded-full transition-colors ${aiOnly ? 'bg-teal' : 'bg-cream/20'}`}
        >
          <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-cream transition-all ${aiOnly ? 'left-[18px]' : 'left-0.5'}`} />
        </button>
      </label>
    </div>
  )
}

export function Avatar({ label, color, size = 28, live = false }: { label: string; color: string; size?: number; live?: boolean }) {
  return (
    <span
      className={`relative grid shrink-0 place-items-center rounded-full font-mono font-bold text-ink ${live ? 'ring-2 ring-good ring-offset-2 ring-offset-ink' : ''}`}
      style={{ width: size, height: size, background: color, fontSize: Math.round(size * 0.36) }}
      aria-hidden="true"
    >
      {label}
    </span>
  )
}

function Bubble({ it, first, place }: { it: Item; first: boolean; place: PlaceDef }) {
  if (it.kind === 'system')
    return (
      <div className="bubble-in flex justify-center py-1" data-msg="system">
        <span className="rounded-full bg-cream/[0.06] px-3 py-1 text-center text-[11.5px] text-cream/55">{it.text}</span>
      </div>
    )
  if (it.kind === 'me')
    return (
      <div className={`bubble-in flex flex-col items-end ${first ? 'pt-1.5' : ''}`} data-msg="me" data-room={it.room ? '1' : '0'}>
        {first && it.asKeeper && <span className="mb-0.5 font-mono text-[9.5px] font-bold tracking-[0.16em] text-gold">YOU · AT THE COUNTER</span>}
        <div
          className={`max-w-[82%] rounded-2xl rounded-br-md px-3.5 py-2 text-[14px] leading-snug break-words ${
            it.state === 'failed' ? 'border border-bad/60 bg-transparent text-cream/70' : 'bg-gradient-to-br from-coral to-peach text-ink'
          } ${it.state === 'sending' ? 'opacity-70' : ''}`}
        >
          {it.text}
        </div>
        {it.state === 'failed' && <span className="mt-0.5 text-[11px] text-bad">Not sent. {it.error}</span>}
      </div>
    )
  if (it.kind === 'ai')
    return (
      <div className={`bubble-in flex items-end gap-2 ${first ? 'pt-1.5' : ''}`} data-msg="keeper" data-ai="1">
        {first ? <Avatar label={initials(place.keeper.name)} color={place.color} /> : <span className="w-7 shrink-0" />}
        <div className="min-w-0 max-w-[82%]">
          {first && (
            <div className="mb-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-cream/55">
              <span className="font-semibold text-cream/75">{place.keeper.name}</span>
              <span className="flex items-center gap-0.5 rounded bg-teal/15 px-1 font-mono text-[9px] font-bold tracking-[0.12em] text-teal" title="Answers come from an AI playing this keeper">
                <Icon name="sparkle" className="h-2.5 w-2.5" strokeWidth={2.4} />
                AI
              </span>
              {it.cover && <span className="text-cream/40 italic">{it.cover}</span>}
            </div>
          )}
          <div className="rounded-2xl rounded-bl-md bg-cream px-3.5 py-2 text-[14px] leading-snug break-words text-ink">{it.text}</div>
        </div>
      </div>
    )
  const keeper = it.kind === 'keeper'
  return (
    <div className={`bubble-in flex items-end gap-2 ${first ? 'pt-1.5' : ''}`} data-msg={keeper ? 'live-keeper' : 'visitor'}>
      {first ? <Avatar label={initials(it.name)} color={keeper ? '#7ee2a8' : colorFor(it.from)} live={keeper} /> : <span className="w-7 shrink-0" />}
      <div className="min-w-0 max-w-[82%]">
        {first && (
          <div className="mb-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-cream/55">
            <span className="font-semibold text-cream/80">{it.name}</span>
            {keeper && <span className="rounded bg-good/15 px-1 font-mono text-[9px] font-bold tracking-[0.12em] text-good">LIVE · AT THE COUNTER</span>}
            <button type="button" onClick={() => setMuted(it.from, true)} className="text-cream/35 underline-offset-2 hover:text-cream/70 hover:underline" aria-label={`Mute ${it.name}`} data-mute={it.from}>
              mute
            </button>
          </div>
        )}
        <div className={`rounded-2xl rounded-bl-md px-3.5 py-2 text-[14px] leading-snug break-words ${keeper ? 'border border-good/25 bg-good/10 text-cream' : 'bg-cream/[0.08] text-cream'}`}>{it.text}</div>
      </div>
    </div>
  )
}
