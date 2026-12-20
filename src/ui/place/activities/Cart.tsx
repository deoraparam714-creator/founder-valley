/** Mall, supermarket, market, flowers: fill a bag (pretend money), haggle where that's the custom. */
import { useState } from 'react'
import type { PlaceDef } from '../../../game/places'
import { Icon } from '../icons'
import { keeperSays, reward, type Reward } from '../visit'
import { ActivityTitle, Btn, JustForFun, RewardNote } from './kit'
import type { ShopItem } from './data'

const rs = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
const HAGGLE = ['Okay okay, a little less. For you only.', 'Last price, I am losing money here!', 'Final! Fine, take it, take it.']

export function CartActivity({ place, shop }: { place: PlaceDef; shop: { title: string; sub: string; items: ShopItem[]; haggle: boolean } }) {
  const [qty, setQty] = useState<number[]>(() => shop.items.map(() => 0))
  const [off, setOff] = useState(0)
  const [haggles, setHaggles] = useState(0)
  const [paid, setPaid] = useState(false)
  const [got, setGot] = useState<Reward | null>(null)
  const [bump, setBump] = useState(0)

  const count = qty.reduce((a, b) => a + b, 0)
  const total = qty.reduce((a, q, i) => a + q * shop.items[i].price, 0)
  const add = (i: number, d: number) => {
    if (paid) return
    setQty((q) => q.map((v, k) => (k === i ? Math.max(0, Math.min(9, v + d)) : v)))
    if (d > 0) setBump((b) => b + 1)
  }
  const haggle = () => {
    if (haggles >= HAGGLE.length || !count) return
    keeperSays(HAGGLE[haggles])
    setOff((o) => Math.min(0.2, o + [0.08, 0.06, 0.04][haggles]))
    setHaggles((h) => h + 1)
  }
  const pay = () => {
    if (!count) return
    setPaid(true)
    setGot(reward(`shop:${place.id}`, { emotional: 2, social: 1 }))
  }
  const reset = () => {
    setQty(shop.items.map(() => 0))
    setOff(0)
    setHaggles(0)
    setPaid(false)
    setGot(null)
  }

  return (
    <div data-activity="cart">
      <ActivityTitle icon="bag" title={shop.title} sub={shop.sub} color={place.color} />
      {!paid ? (
        <>
          <div className="space-y-1.5">
            {shop.items.map((it, i) => (
              <div key={it.name} className="flex items-center gap-3 rounded-xl border border-cream/10 bg-cream/[0.03] px-3 py-2">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `${place.color}22`, color: place.color }}>
                  <Icon name={it.icon} className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold">{it.name}</span>
                  <span className="font-mono text-[11px] text-cream/50">{rs(it.price)}</span>
                </span>
                {qty[i] > 0 && (
                  <>
                    <button type="button" onClick={() => add(i, -1)} aria-label={`One less ${it.name}`} className="grid h-8 w-8 place-items-center rounded-lg border border-cream/15 text-[16px] text-cream/80">
                      −
                    </button>
                    <span className="w-4 text-center font-mono text-[13px] font-bold">{qty[i]}</span>
                  </>
                )}
                <button type="button" onClick={() => add(i, 1)} aria-label={`Add ${it.name}`} data-cart-add={it.name} className="grid h-8 w-8 place-items-center rounded-lg bg-cream text-[16px] font-bold text-ink active:scale-95">
                  +
                </button>
              </div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3 rounded-2xl bg-ink/50 p-3">
            <span key={bump} className={`relative grid h-10 w-10 place-items-center rounded-xl bg-cream/[0.08] ${bump ? 'served-in' : ''}`}>
              <Icon name="bag" className="h-5 w-5" />
              {count > 0 && <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-coral px-1 font-mono text-[10px] font-bold text-ink">{count}</span>}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-mono text-[16px] font-bold">
                {off > 0 && <span className="mr-2 text-[12px] text-cream/40 line-through">{rs(total)}</span>}
                {rs(total * (1 - off))}
              </span>
              {off > 0 && <span className="text-[11px] text-good">You saved {rs(total * off)}</span>}
            </span>
            {shop.haggle && (
              <Btn kind="ghost" onClick={haggle} disabled={!count || haggles >= HAGGLE.length} className="!px-3" data-haggle>
                Haggle
              </Btn>
            )}
            <Btn onClick={pay} disabled={!count} className="!px-3" data-cart-pay>
              Pay
            </Btn>
          </div>
          <JustForFun />
        </>
      ) : (
        <div className="flex flex-col items-center" data-cart-paid>
          <div className="print-out paper w-full max-w-[260px] rounded-b-xl p-4 font-mono text-[12px] shadow-xl">
            <div className="text-center font-bold tracking-[0.2em]">{place.name.toUpperCase()}</div>
            <div className="my-2 border-t border-dashed border-ink/30" />
            {shop.items.map((it, i) =>
              qty[i] ? (
                <div key={it.name} className="flex justify-between gap-2">
                  <span className="truncate">
                    {qty[i]} × {it.name}
                  </span>
                  <span>{rs(qty[i] * it.price)}</span>
                </div>
              ) : null,
            )}
            {off > 0 && (
              <div className="flex justify-between text-ink/60">
                <span>Haggled</span>
                <span>−{rs(total * off)}</span>
              </div>
            )}
            <div className="my-2 border-t border-dashed border-ink/30" />
            <div className="flex justify-between font-bold">
              <span>TOTAL</span>
              <span>{rs(total * (1 - off))}</span>
            </div>
            <div className="mt-2 text-center text-[10px] text-ink/50">PRETEND MONEY · THANK YOU, VISIT AGAIN</div>
          </div>
          <RewardNote reward={got} />
          <Btn kind="ghost" onClick={reset} className="mt-3">
            Shop again
          </Btn>
        </div>
      )}
    </div>
  )
}
