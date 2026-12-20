import { useGame } from '../game/store'
import { Atmosphere } from './Atmosphere'
import { Buildings } from './Buildings'
import { City } from './city/City'
import { Ghosts } from './Ghosts'
import { InteractTracker } from './InteractTracker'
import { CameraProbe } from './camProbe'
import { Waypoint } from './Waypoint'
import { CameraRig } from './CameraRig'
import { HomeInterior } from './HomeInterior'
import { HomePlot } from './HomePlot'
import { BUS_STOP } from './layout'
import { NPCs } from './NPCs'
import { Player } from './Player'
import { Props } from './Props'
import { Skyline } from './Sky'
import { Street } from './Street'
import { BusStop, Traffic } from './Traffic'

/** The street by day/evening, or the founder's home at night (the interior replaces the street entirely). */
export function World() {
  const atHome = useGame((s) => s.phase === 'home')
  if (atHome) return <HomeInterior />
  return (
    <>
      <Atmosphere />
      <Skyline />
      <City />
      <Street />
      <Buildings />
      <Props />
      <BusStop position={[BUS_STOP.x, 0, BUS_STOP.z]} />
      <Traffic />
      <HomePlot />
      <NPCs />
      <Ghosts />
      <Player />
      <InteractTracker />
      <Waypoint />
      <CameraProbe />
      <CameraRig />
    </>
  )
}
