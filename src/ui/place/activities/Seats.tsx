/** Cinema: pick a film and a seat. Co-working: pick a hot desk. */
import { useMemo, useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { useGame } from '../../../game/store'
import { Icon } from '../icons'
import { reward, type Reward } from '../visit'
import { ActivityTitle, Btn, RewardNote, seeded } from './kit'

const FILMS = [
  { title: 'Monsoon Startup', tag: 'Drama · 2h 10m', time: '4:15 PM' },
  { title: 'The Last Auto Home', tag: 'Comedy · 1h 55m', time: '7:00 PM' },
  { title: 'Kaveri Nights', tag: 'Romance · 2h 20m', time: '9:45 PM' },
]

export function SeatsActivity({ place }: { place: PlaceDef }) {
  const cinema = place.kind === 'cinema'
  const day = useGame((s) => s.life.day)
  const [film, setFilm] = useState(0)
  const [seat, setSeat] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [got, setGot] = useState<Reward | null>(null)
  const rows = cinema ? ['A', 'B', 'C', 'D', 'E', 'F'] : ['A', 'B', 'C', 'D']
  const cols = cinema ? 10 : 6
  const taken = useMemo(() => {
    const r = seeded(`${place.id}|${day}|${film}`)
    const out = new Set<string>()
    for (const row of rows) for (let c = 1; c <= cols; c++) if (r() < (cinema ? 0.38 : 0.45)) out.add(`${row}${c}`)
    return out
    // rows/cols follow `cinema`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [place.id, day, film, cinema])
  const zone = (row: string, c: number) => (c === 1 || c === cols ? 'by the window' : row === 'A' ? 'near the coffee machine' : row === rows[rows.length - 1] ? 'quiet zone' : 'middle of the action')

  const confirm = () => {
    if (!seat) return
    setDone(true)
    setGot(reward(cinema ? `cinema:${place.id}` : `desk:${place.id}`, cinema ? { emotional: 2, social: 1 } : { functional: 2 }))
  }

  return (
    <div data-activity="seats">
      <ActivityTitle
        icon={cinema ? 'ticket' : 'laptop'}
        title={cinema ? 'Pick a seat' : 'Grab a hot desk'}
        sub={cinema ? 'Tonight on screen one.' : 'Free desks are open. Power backup included.'}
        color={place.color}
      />
      {!done ? (
        <>
          {cinema && (
            <div className="mb-3 flex gap-1.5 overflow-x-auto no-scrollbar">
              {FILMS.map((f, i) => (
                <button
                  key={f.title}
                  type="button"
                  onClick={() => {
                    setFilm(i)
                    setSeat(null)
                  }}
                  className={`shrink-0 rounded-xl border px-3 py-2 text-left ${film === i ? 'border-transparent bg-cream text-ink' : 'border-cream/12 bg-cream/[0.04] text-cream'}`}
                >
                  <div className="text-[13px] font-semibold whitespace-nowrap">{f.title}</div>
                  <div className={`text-[10.5px] whitespace-nowrap ${film === i ? 'text-ink/60' : 'text-cream/50'}`}>
                    {f.time} · {f.tag}
                  </div>
                </button>
              ))}
            </div>
          )}
          <div className="rounded-2xl border border-cream/10 bg-ink/50 p-3">
            {cinema && <div className="mx-auto mb-3 h-1.5 w-3/4 rounded-full bg-gradient-to-r from-transparent via-cream/60 to-transparent" title="Screen" />}
            <div className="flex flex-col items-center gap-1">
              {rows.map((row) => (
                <div key={row} className="flex items-center gap-1">
                  <span className="w-3 font-mono text-[9px] text-cream/35">{row}</span>
                  {Array.from({ length: cols }, (_, i) => {
                    const id = `${row}${i + 1}`
                    const busy = taken.has(id)
                    const on = seat === id
                    return (
                      <button
                        key={id}
                        type="button"
                        disabled={busy}
                        onClick={() => setSeat(id)}
                        aria-label={busy ? `${id} taken` : `${cinema ? 'Seat' : 'Desk'} ${id}`}
                        aria-pressed={on}
                        data-seat={id}
                        className={`${cinema ? 'h-[22px] w-[22px] rounded-t-[7px] rounded-b-[3px]' : 'h-[30px] w-[38px] rounded-md'} ${
                          cinema && i === cols / 2 ? 'ml-2' : ''
                        } transition-all ${busy ? 'cursor-not-allowed bg-cream/10' : on ? 'scale-110 bg-gold' : 'bg-teal/35 hover:bg-teal/60'}`}
                      />
                    )
                  })}
                </div>
              ))}
            </div>
            <div className="mt-3 flex justify-center gap-4 text-[10.5px] text-cream/50">
              <span className="flex items-center gap-1">
                <i className="h-2.5 w-2.5 rounded-sm bg-teal/35" /> free
              </span>
              <span className="flex items-center gap-1">
                <i className="h-2.5 w-2.5 rounded-sm bg-cream/10" /> taken
              </span>
              <span className="flex items-center gap-1">
                <i className="h-2.5 w-2.5 rounded-sm bg-gold" /> yours
              </span>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <span className="text-[12.5px] text-cream/60">{seat ? `${cinema ? 'Seat' : 'Desk'} ${seat}${cinema ? '' : `, ${zone(seat[0], Number(seat.slice(1)))}`}` : `Pick a free ${cinema ? 'seat' : 'desk'}`}</span>
            <Btn onClick={confirm} disabled={!seat} data-seat-confirm>
              {cinema ? 'Get ticket' : 'Check in'}
            </Btn>
          </div>
        </>
      ) : (
        <div className="flex flex-col items-center">
          <div className="paper tear-off relative flex w-full max-w-[290px] overflow-hidden rounded-2xl shadow-xl" data-ticket>
            <div className="flex-1 p-4">
              <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/50">{cinema ? 'ADMIT ONE' : 'HOT DESK PASS'}</div>
              <div className="mt-1 font-display text-[18px] leading-tight font-bold">{cinema ? FILMS[film].title : place.name}</div>
              <div className="mt-1 text-[12px] text-ink/60">{cinema ? `${FILMS[film].time} · Screen 1` : 'Today · Wi-Fi: ask Arjun'}</div>
            </div>
            <div className="grid w-20 place-items-center border-l-2 border-dashed border-ink/25 bg-gold/40">
              <div className="text-center">
                <div className="font-mono text-[9px] text-ink/60">{cinema ? 'SEAT' : 'DESK'}</div>
                <div className="font-mono text-[22px] font-bold">{seat}</div>
              </div>
            </div>
          </div>
          <div className="mt-2 flex items-center gap-1.5 text-[12px] text-cream/50">
            <Icon name={cinema ? 'ticket' : 'laptop'} className="h-4 w-4" />
            {cinema ? 'Enjoy the show. Phone on silent!' : 'Heads down. Ship something today.'}
          </div>
          <RewardNote reward={got} />
          <Btn
            kind="ghost"
            className="mt-3"
            onClick={() => {
              setDone(false)
              setSeat(null)
              setGot(null)
            }}
          >
            {cinema ? 'Another show' : 'Change desk'}
          </Btn>
        </div>
      )}
    </div>
  )
}
