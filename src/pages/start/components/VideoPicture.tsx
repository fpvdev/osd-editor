import { PlayIcon } from 'lucide-react'

import { OsdCanvas } from '@/components/OsdCanvas'
import { placeParams, type Places } from '@/lib/ardupilot/places'
import { createScene } from '@/lib/ardupilot/scene'
import type { OsdFont } from '@/lib/font/types'

import { NO_FONT, pictureDisplay } from './pictureDisplay'
import mountains from './videoPicture.jpg'

const DISPLAY = pictureDisplay(25, 9, [68, 102])

const PLACES: Places = {
  RSSI: [1, 0],
  SATS: [0, 1],
  COMPASS: [12, 0],
  HOME: [9, 1],
  BAT_VOLT: [19, 0],
  CURRENT: [20, 1],
  GSPEED: [1, 4],
  HORIZON: [12, 4],
  ALTITUDE: [19, 4],
  FLTMODE: [1, 7],
  BATUSED: [19, 7],
}

const SCENE = createScene(placeParams(PLACES), 1, 'flight', DISPLAY)

/** Flight modes on the timeline. */
const MODES = [
  { color: 'bg-orange-400', size: 1 },
  { color: 'bg-cyan-400', size: 5 },
  { color: 'bg-purple-400', size: 3 },
  { color: 'bg-yellow-300', size: 1.5 },
  { color: 'bg-cyan-400', size: 2 },
]

/** A video in the player. The camera of the picture is tilted like the artificial horizon. */
export function VideoPicture({ font }: { font: OsdFont | null }) {
  return (
    <>
      <OsdCanvas
        font={font ?? NO_FONT}
        scene={SCENE}
        label="OSD over a video"
        isPlaying={false}
        picture={<img src={mountains} alt="" className="size-full object-cover" />}
      />
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-linear-to-t from-black/80 to-transparent px-3 pt-5 pb-2">
        <PlayIcon className="size-3.5 fill-white text-white" />
        <div className="relative flex-1">
          <div className="relative flex h-1 gap-px overflow-hidden rounded-full">
            {MODES.map(({ color, size }, i) => (
              <span key={i} className={color} style={{ flexGrow: size }} />
            ))}
            {/* The rest of the video is not played yet. */}
            <span className="absolute inset-y-0 right-0 left-3/5 bg-black/60" />
          </div>
          <span className="absolute top-1/2 left-3/5 size-2.5 -translate-1/2 rounded-full bg-white" />
        </div>
      </div>
    </>
  )
}
