/** Which activity a place offers (null: the conversation is the point, e.g. the college). */
import type { ReactNode } from 'react'
import type { PlaceDef } from '../../../game/places'
import { ACTIVITY_LABEL } from '../kinds'
import { BankActivity } from './Bank'
import { BoardActivity } from './Board'
import { BreatheActivity } from './Breathe'
import { CartActivity } from './Cart'
import { CheckupActivity } from './Checkup'
import { CricketActivity } from './Cricket'
import { menuFor, NOTICES, SHOPS } from './data'
import { MenuActivity } from './Menu'
import { QuizActivity } from './Quiz'
import { RepsActivity } from './Reps'
import { SeatsActivity } from './Seats'
import { ShelfActivity } from './Shelf'
import { BusActivity, MetroActivity } from './Travel'
import { FuelActivity, RentActivity, TuneUpActivity } from './Vehicles'

export function activityFor(place: PlaceDef): { label: string; node: ReactNode } | null {
  const label = ACTIVITY_LABEL[place.kind]
  if (!label) return null
  const node = build(place)
  return node ? { label, node } : null
}

function build(p: PlaceDef): ReactNode {
  switch (p.kind) {
    case 'cafe':
    case 'chai':
    case 'restaurant':
    case 'bakery':
    case 'juice':
    case 'canteen':
    case 'home':
    case 'salon': {
      const menu = menuFor(p.id, p.kind)
      return menu ? <MenuActivity place={p} menu={menu} /> : null
    }
    case 'metro':
      return <MetroActivity place={p} />
    case 'busstand':
      return <BusActivity />
    case 'library':
    case 'books':
      return <ShelfActivity place={p} />
    case 'boatclub':
    case 'garden':
      return <BreatheActivity place={p} />
    case 'gym':
      return <RepsActivity place={p} />
    case 'hospital':
      return <CheckupActivity place={p} />
    case 'mall':
    case 'supermarket':
    case 'market':
    case 'flowers': {
      const shop = SHOPS[p.kind]
      return shop ? <CartActivity place={p} shop={shop} /> : null
    }
    case 'cinema':
    case 'cowork':
      return <SeatsActivity place={p} />
    case 'trucks':
      return <RentActivity place={p} />
    case 'garage':
      return <TuneUpActivity place={p} />
    case 'petrol':
      return <FuelActivity place={p} />
    case 'police':
      return <QuizActivity place={p} />
    case 'bank':
      return <BankActivity place={p} />
    case 'stadium':
      return <CricketActivity place={p} />
    case 'techpark':
    case 'office': {
      const n = NOTICES[p.kind]
      return n ? <BoardActivity place={p} notices={n} /> : null
    }
    default:
      return null
  }
}
