/** A bookshelf: pull a spine, read the one-line lesson. */
import { useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { reward, type Reward } from '../visit'
import { ActivityTitle, Btn, RewardNote } from './kit'
import { BOOKS } from './data'

export function ShelfActivity({ place }: { place: PlaceDef }) {
  const [open, setOpen] = useState<number | null>(null)
  const [read, setRead] = useState<number[]>([])
  const [got, setGot] = useState<Reward | null>(null)
  const library = place.kind === 'library'

  const pull = (i: number) => {
    setOpen(i)
    if (!read.includes(i)) {
      const next = [...read, i]
      setRead(next)
      // two lessons make a reading session
      if (next.length === 2) setGot(reward(`read:${place.id}`, { functional: 2, emotional: 1 }))
    }
  }
  const book = open === null ? null : BOOKS[open]

  return (
    <div data-activity="shelf">
      <ActivityTitle
        icon="book"
        title={library ? 'The founders shelf' : 'Staff picks'}
        sub={library ? 'Pull a book. Every one has a lesson on its first page.' : 'Browse the shelf. Nobody minds if you read standing.'}
        color={place.color}
      />
      <div className="rounded-2xl border border-cream/10 bg-[#2a1b14] p-3 pb-0 shadow-[inset_0_-10px_20px_-12px_rgba(0,0,0,0.6)]">
        <div className="flex h-[150px] items-end gap-[5px] overflow-x-auto pb-0 no-scrollbar">
          {BOOKS.map((b, i) => (
            <button
              key={b.title}
              type="button"
              onClick={() => pull(i)}
              data-book={b.title}
              aria-label={`Read “${b.title}”`}
              className="group relative shrink-0 rounded-t-[4px] transition-transform duration-200 ease-out hover:-translate-y-2 focus-visible:-translate-y-2"
              style={{
                width: 30,
                height: `${Math.round(b.h * 140)}px`,
                background: `linear-gradient(90deg, ${b.color}, ${b.color}cc 60%, ${b.color}99)`,
                transform: open === i ? 'translateY(-16px)' : undefined,
                boxShadow: 'inset -3px 0 0 rgba(0,0,0,0.18), inset 2px 0 0 rgba(255,255,255,0.18)',
              }}
            >
              <span
                className="absolute inset-x-0 top-2 bottom-2 flex items-center justify-center overflow-hidden text-[10px] leading-none font-bold whitespace-nowrap text-ink/80"
                style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
              >
                {b.title}
              </span>
              {read.includes(i) && <span className="absolute top-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full bg-ink/60" />}
            </button>
          ))}
        </div>
        <div className="-mx-3 h-3 bg-[#4a3022]" />
      </div>
      {book ? (
        <div key={book.title} className="anim-fade-up paper mt-3 rounded-2xl p-4" data-lesson>
          <div className="font-mono text-[10px] font-bold tracking-[0.2em] text-ink/45">PAGE ONE</div>
          <div className="mt-1 font-display text-[17px] font-bold">{book.title}</div>
          <p className="mt-1.5 text-[14px] leading-snug text-ink/80">{book.lesson}</p>
          <div className="mt-3 flex justify-end">
            <Btn kind="ghost" onClick={() => setOpen(null)} className="!border-ink/15 !bg-transparent !py-1.5 !text-[12.5px] !text-ink/70">
              Put it back
            </Btn>
          </div>
        </div>
      ) : (
        <div className="mt-3 text-[12.5px] text-cream/50">{read.length ? `${read.length} read. Another?` : 'Tap a spine.'}</div>
      )}
      <RewardNote reward={got} />
    </div>
  )
}
