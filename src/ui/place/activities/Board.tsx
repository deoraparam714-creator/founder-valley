/** Tech park / investor office: a notice board. Tap a pinned card to read it. */
import { useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { Icon } from '../icons'
import { reward, type Reward } from '../visit'
import { ActivityTitle, RewardNote } from './kit'
import type { Notice } from './data'

export function BoardActivity({ place, notices }: { place: PlaceDef; notices: Notice[] }) {
  const [open, setOpen] = useState<number[]>([])
  const [got, setGot] = useState<Reward | null>(null)
  const flip = (i: number) => {
    if (open.includes(i)) return setOpen(open.filter((x) => x !== i))
    const next = [...open, i]
    setOpen(next)
    if (next.length === 2 && !got) setGot(reward(`board:${place.id}`, { functional: 1, social: 1 }))
  }
  return (
    <div data-activity="board">
      <ActivityTitle icon="pin" title="Notice board" sub="Tap a card to read it." color={place.color} />
      <div className="grid grid-cols-2 gap-2 rounded-2xl bg-[#6b4a32]/60 p-2.5 shadow-[inset_0_0_30px_rgba(0,0,0,0.35)]">
        {notices.map((n, i) => {
          const on = open.includes(i)
          return (
            <button
              key={n.title}
              type="button"
              onClick={() => flip(i)}
              aria-expanded={on}
              data-notice={n.title}
              className="relative min-h-[92px] rounded-lg p-2.5 pt-4 text-left text-ink shadow-md transition-transform duration-200 hover:-rotate-1"
              style={{ background: on ? '#fff4e6' : n.color, transform: `rotate(${i % 2 ? 1.2 : -1.4}deg)` }}
            >
              <span className="absolute top-1 left-1/2 -translate-x-1/2 text-bad">
                <Icon name="pin" className="h-3.5 w-3.5" />
              </span>
              <span className="block text-[12.5px] leading-tight font-bold">{n.title}</span>
              {on ? <span className="anim-fade-up mt-1 block text-[11.5px] leading-snug text-ink/75">{n.body}</span> : <span className="mt-1 block text-[10.5px] text-ink/55">Tap to read</span>}
            </button>
          )
        })}
      </div>
      <RewardNote reward={got} />
    </div>
  )
}
