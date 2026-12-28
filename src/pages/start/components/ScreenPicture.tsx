import { OsdCanvas } from '@/components/OsdCanvas'
import { usePlaying } from '@/hooks/usePlaying'
import { placeParams, type Places } from '@/lib/ardupilot/places'
import { createScene } from '@/lib/ardupilot/scene'
import type { OsdFont } from '@/lib/font/types'

import { NO_FONT, pictureDisplay } from './pictureDisplay'

const DISPLAY = pictureDisplay(35, 13, [52, 78])

const PLACES: Places = {
  RSSI: [1, 1],
  SATS: [0, 2],
  COMPASS: [17, 1],
  HOME: [14, 2],
  BAT_VOLT: [29, 1],
  CURRENT: [30, 2],
  BATUSED: [29, 3],
  GSPEED: [1, 6],
  HORIZON: [17, 6],
  ALTITUDE: [29, 6],
  THROTTLE: [0, 10],
  FLTMODE: [1, 11],
  GPSLAT: [22, 10],
  GPSLONG: [22, 11],
}

const SCENE = createScene(placeParams(PLACES), 1, 'flight', DISPLAY)

/** A tidy layout in flight. */
export function ScreenPicture({ font }: { font: OsdFont | null }) {
  const { isPlaying } = usePlaying()

  return (
    <OsdCanvas font={font ?? NO_FONT} scene={SCENE} label="OSD in flight" isPlaying={isPlaying} />
  )
}
