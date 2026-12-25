import { ScreenCanvas } from '@/components/ScreenCanvas'
import { usePlaying } from '@/hooks/usePlaying'
import { ELEMENT_IDS, type ElementId } from '@/lib/ardupilot/draw'
import { PICTURE, type Display } from '@/lib/ardupilot/goggles'
import type { Params } from '@/lib/ardupilot/params'
import { FHD_TILE, type OsdFont } from '@/lib/font/types'

/** Goggles have more cells, but this picture is small. */
const GRID = { x: 0, y: 0, columns: 35, rows: 13 }
const CELL = { cellWidth: 52, cellHeight: 78 }

const DISPLAY: Display = {
  ...GRID,
  ...CELL,
  left: (PICTURE.width - GRID.columns * CELL.cellWidth) / 2,
  top: (PICTURE.height - GRID.rows * CELL.cellHeight) / 2,
  visible: GRID,
}

const PLACES: Partial<Record<ElementId, [x: number, y: number]>> = {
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

const PARAMS: Params = new Map(
  ELEMENT_IDS.flatMap((id): [string, number][] => {
    const [x, y] = PLACES[id] ?? [0, 0]

    return [
      [`OSD1_${id}_EN`, PLACES[id] ? 1 : 0],
      [`OSD1_${id}_X`, x],
      [`OSD1_${id}_Y`, y],
    ]
  }),
)

/** Shows the camera alone until the font is ready. */
const NO_FONT: OsdFont = { format: 'new', tile: FHD_TILE, glyphs: [] }

/** A tidy layout in flight. */
export function ScreenPicture({ font }: { font: OsdFont | null }) {
  const { isPlaying } = usePlaying()

  return (
    <ScreenCanvas
      font={font ?? NO_FONT}
      params={PARAMS}
      screen={1}
      scene="flight"
      display={DISPLAY}
      camera="wide"
      isPlaying={isPlaying}
    />
  )
}
