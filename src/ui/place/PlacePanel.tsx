/**
 * The place panel: walk into a café, a stall, a station… and the keeper greets you ("What's up?").
 * Chat with the AI keeper, or with a live player running the counter, and try the place's activity.
 *
 * Phones (portrait): a bottom sheet with Chat / activity tabs. Phones (landscape): a sheet on the right.
 * Tablets: a centred panel with tabs. Laptops: chat and activity side by side.
 */
import { useEffect, useMemo, useState } from 'react'
import { PLACE_BY_ID, type PlaceDef } from '../../game/places'
import { useGame } from '../../game/store'
import { claimCounter, enterRoom, exitRoom, releaseCounter, setMuted, useLive } from '../../live/client'
import { typingInField } from '../../world/interact'
import { activityFor } from './activities'
import { Avatar, ChatPane } from './Chat'
import { Icon, KIND_ICON } from './icons'
import { KIND_LABEL } from './kinds'
import { useLayout, type Layout } from './layout'
import { colorFor, initials, useRoom, type RoomInfo } from './room'
import { endVisit, setTab, startVisit, useVisit } from './visit'
import './place.css'

export function PlacePanel() {
  const id = useGame((s) => s.place)
  const place = id ? PLACE_BY_ID[id] : null
  if (!place) return null
  return <Panel key={place.id} place={place} />
}

function Panel({ place }: { place: PlaceDef }) {
  const close = useGame((s) => s.closePlace)
  const { layout, view } = useLayout()
  const room = useRoom(place)
  const tab = useVisit((s) => s.tab)
  const unread = useVisit((s) => s.unread)
  const activity = useMemo(() => activityFor(place), [place])
  const [people, setPeople] = useState(false)

  useEffect(() => {
    startVisit(place.id)
    enterRoom(place.id)
    return () => {
      exitRoom()
      endVisit()
    }
  }, [place.id])

  // Esc leaves (Esc inside the chat box is handled there: it clears focus first)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || typingInField()) return
      e.preventDefault()
      close()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [close])

  const wide = layout === 'wide'
  const tabs = !wide && !!activity
  const showChat = wide || !tabs || tab === 'chat'
  const showActivity = !!activity && (wide || tab === 'activity')
  const kbOpen = view.h - view.vh > 120

  const outer: Record<Layout, string> = {
    sheet: 'fixed inset-x-0 z-40 flex flex-col justify-end bg-gradient-to-b from-transparent via-ink/20 to-ink/60',
    side: 'fixed inset-x-0 z-40 flex justify-end bg-gradient-to-r from-transparent to-ink/50',
    center: 'fixed inset-0 z-40 flex items-center justify-center bg-ink/45 px-6 pt-24 pb-6 backdrop-blur-[2px]',
    wide: 'fixed inset-0 z-40 flex items-center justify-center bg-ink/40 px-8 pt-24 pb-8 backdrop-blur-[2px]',
  }
  const panel: Record<Layout, string> = {
    sheet: 'place-sheet w-full rounded-t-[26px]',
    side: 'place-side h-full w-[min(440px,62vw)] rounded-l-[22px]',
    center: 'place-pop h-[min(780px,100%)] w-full max-w-[580px] rounded-3xl',
    wide: 'place-pop h-[min(700px,100%)] w-full max-w-[980px] rounded-3xl',
  }
  const outerStyle = layout === 'sheet' || layout === 'side' ? { top: view.vtop, height: view.vh } : undefined
  const panelStyle = layout === 'sheet' ? { height: kbOpen ? '100%' : 'min(84%, 760px)' } : undefined

  return (
    <div className={outer[layout]} style={outerStyle} data-place-panel={place.id} data-layout={layout}>
      <section
        className={`glass grain relative flex flex-col overflow-hidden ${panel[layout]}`}
        style={{ ...panelStyle, background: 'linear-gradient(180deg, rgba(38, 29, 66, 0.93), rgba(27, 21, 48, 0.97))' }}
        aria-label={`${place.name}, ${KIND_LABEL[place.kind]}`}
        role="dialog"
      >
        <div className="h-1.5 w-full shrink-0" style={{ background: `linear-gradient(90deg, ${place.color}, transparent)` }} />
        {layout === 'sheet' && <div className="mx-auto mt-1.5 h-1 w-10 shrink-0 rounded-full bg-cream/20" aria-hidden="true" />}
        <Header place={place} room={room} compact={layout === 'sheet' || layout === 'side'} tight={layout === 'side'} people={people} setPeople={setPeople} />

        {tabs && (
          <div className="mx-4 mb-1 flex shrink-0 rounded-xl bg-ink/60 p-1" role="tablist">
            {(['chat', 'activity'] as const).map((t) => (
              <button
                key={t}
                type="button"
                role="tab"
                aria-selected={tab === t}
                data-tab={t}
                onClick={() => setTab(t)}
                className={`relative flex flex-1 items-center justify-center gap-1.5 rounded-lg py-1.5 text-[13px] font-semibold transition-colors ${tab === t ? 'bg-cream text-ink' : 'text-cream/65 hover:text-cream'}`}
              >
                <Icon name={t === 'chat' ? 'chat' : KIND_ICON[place.kind]} className="h-4 w-4" />
                {t === 'chat' ? 'Chat' : activity!.label}
                {t === 'chat' && unread > 0 && tab !== 'chat' && <span className="absolute top-1 right-3 h-2 w-2 rounded-full bg-coral" aria-label={`${unread} new`} />}
              </button>
            ))}
          </div>
        )}

        <div className={`flex min-h-0 flex-1 ${wide ? 'flex-row' : 'flex-col'}`}>
          <div className={`min-h-0 min-w-0 flex-1 flex-col ${showChat ? 'flex' : 'hidden'}`}>
            <ChatPane place={place} room={room} active={showChat} />
          </div>
          {activity && (
            <div
              className={`thin-scroll min-h-0 overflow-y-auto overscroll-contain p-4 ${showActivity ? 'block' : 'hidden'} ${wide ? 'w-[400px] shrink-0 border-l border-cream/10 bg-ink/25' : 'flex-1'}`}
              data-activity-pane
            >
              {activity.node}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}

function Header({ place, room, compact, tight, people, setPeople }: { place: PlaceDef; room: RoomInfo; compact: boolean; tight: boolean; people: boolean; setPeople: (v: boolean) => void }) {
  const close = useGame((s) => s.closePlace)
  const busyClaim = useLive((s) => s.busyClaim)
  const mutes = useLive((s) => s.mutes)
  const n = room.others.length
  return (
    <header className={`shrink-0 px-4 ${compact ? 'pt-2 pb-2' : 'pt-4 pb-3'}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 font-mono text-[10.5px] font-bold tracking-[0.24em] uppercase" style={{ color: place.color }}>
            <Icon name={KIND_ICON[place.kind]} className="h-3.5 w-3.5" />
            <span className="truncate">
              {KIND_LABEL[place.kind]} · {place.district}
            </span>
          </div>
          <h2 className={`mt-0.5 font-display leading-tight font-bold text-cream ${compact ? 'text-[21px]' : 'text-[27px]'}`}>{place.name}</h2>
          {!tight && <p className="truncate text-[12.5px] text-cream/55 italic">{place.tagline}</p>}
        </div>
        <button
          type="button"
          onClick={close}
          data-place-close
          aria-label="Leave"
          className="flex shrink-0 items-center gap-1.5 rounded-xl border border-cream/15 bg-cream/[0.05] px-3 py-2 text-[12.5px] font-semibold text-cream/80 transition-colors hover:border-cream/35 hover:text-cream"
        >
          <Icon name="leave" className="h-4 w-4" />
          <span className="max-sm:hidden">Leave</span>
          {!compact && <span className="ml-0.5 rounded border border-cream/20 px-1 font-mono text-[9.5px] text-cream/45">Esc</span>}
        </button>
      </div>

      <div className={`flex items-center gap-2.5 ${compact ? 'mt-2' : 'mt-3'}`}>
        <Avatar label={initials(place.keeper.name)} color={place.color} size={compact ? 34 : 40} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-semibold text-cream">{place.keeper.name}</div>
          <div className="truncate text-[11.5px] text-cream/50">{place.keeper.role}</div>
        </div>
        <StatusPill room={room} />
      </div>

      {room.chatLive && (n > 0 || room.canRun || room.iAmKeeper) && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {n > 0 && (
            <button
              type="button"
              onClick={() => setPeople(!people)}
              aria-expanded={people}
              data-people
              className="flex items-center gap-1.5 rounded-full border border-cream/15 bg-cream/[0.05] px-2.5 py-1 text-[12px] font-semibold text-cream/80 hover:border-cream/35"
            >
              <Icon name="users" className="h-3.5 w-3.5" />
              {room.iAmKeeper ? `${n} visitor${n === 1 ? '' : 's'} here` : `${n} other${n === 1 ? '' : 's'} here`}
              <Icon name="chevron" className={`h-3.5 w-3.5 transition-transform ${people ? 'rotate-180' : ''}`} />
            </button>
          )}
          {room.canRun && (
            <button
              type="button"
              onClick={() => void claimCounter()}
              disabled={busyClaim}
              data-run-counter
              className="flex items-center gap-1.5 rounded-full bg-gold px-3 py-1 text-[12px] font-bold text-ink transition-colors hover:bg-peach disabled:opacity-60"
              title="Other players who walk in will chat with you instead of the AI keeper"
            >
              <Icon name="store" className="h-3.5 w-3.5" strokeWidth={2.2} />
              {busyClaim ? 'Taking the counter…' : 'Run this counter'}
            </button>
          )}
          {room.iAmKeeper && (
            <button
              type="button"
              onClick={() => void releaseCounter()}
              data-close-counter
              className="flex items-center gap-1.5 rounded-full border border-gold/40 px-3 py-1 text-[12px] font-bold text-gold hover:bg-gold/10"
            >
              <Icon name="store" className="h-3.5 w-3.5" strokeWidth={2.2} />
              Close counter
            </button>
          )}
        </div>
      )}

      {people && n > 0 && (
        <ul className="anim-fade-up mt-2 max-h-[150px] space-y-1 overflow-y-auto rounded-xl border border-cream/10 bg-ink/60 p-2 thin-scroll" data-people-list>
          {room.others.map((p) => {
            const muted = mutes.includes(p.id)
            return (
              <li key={p.id} className="flex items-center gap-2 text-[12.5px]">
                <Avatar label={initials(p.n)} color={p.k ? '#7ee2a8' : colorFor(p.id)} size={24} live={p.k} />
                <span className={`min-w-0 flex-1 truncate ${muted ? 'text-cream/35 line-through' : 'text-cream/85'}`}>{p.n}</span>
                {p.k && <span className="font-mono text-[9px] font-bold tracking-[0.12em] text-good">COUNTER</span>}
                {p.ty && <span className="text-[11px] text-cream/45">typing…</span>}
                <button
                  type="button"
                  onClick={() => setMuted(p.id, !muted)}
                  aria-label={muted ? `Unmute ${p.n}` : `Mute ${p.n}`}
                  className="grid h-7 w-7 place-items-center rounded-lg text-cream/55 hover:bg-cream/10 hover:text-cream"
                >
                  <Icon name={muted ? 'mute' : 'speaker'} className="h-4 w-4" />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </header>
  )
}

function StatusPill({ room }: { room: RoomInfo }) {
  if (room.iAmKeeper || room.liveKeeper) {
    const mine = room.iAmKeeper
    return (
      <span
        className={`flex max-w-[58%] shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-[11.5px] font-bold ${mine ? 'bg-gold/15 text-gold' : 'bg-good/15 text-good'}`}
        data-status-pill
        data-live="1"
      >
        <span className={`live-dot h-2 w-2 shrink-0 rounded-full ${mine ? 'bg-gold' : 'bg-good'}`} />
        <span className="truncate">{mine ? "Live · You're at the counter" : `Live · ${room.liveKeeper!.n} is at the counter`}</span>
      </span>
    )
  }
  return (
    <span className="flex shrink-0 items-center gap-1 rounded-full bg-teal/15 px-2.5 py-1 text-[11.5px] font-bold text-teal" data-status-pill data-live="0" title="An AI plays this keeper when no player runs the counter">
      <Icon name="sparkle" className="h-3.5 w-3.5" strokeWidth={2.2} />
      AI keeper
    </span>
  )
}
