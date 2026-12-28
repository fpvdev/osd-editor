import type { FlightLog } from '../ardupilot/log/flightLog'
import { PICTURE } from '../osd/display'
import { formatTime } from '../time'

import type { Clip } from './clips'

const FRAMERATE = 60
const TIMESCALE = 60_000
const FRAME_TICKS = TIMESCALE / FRAMERATE

/** Makes clips with empty frames for the OSD without a video: one for every flight and one for all. */
export function createLogClips(logName: string, { start, end, flights, clockRate }: FlightLog) {
  const createClip = (label: string, from: number, to: number): Clip => {
    const count = Math.max(1, Math.floor((to - from) * FRAMERATE))

    const samples = Array.from({ length: count }, (_, i) => ({
      offset: 0,
      size: 0,
      time: i * FRAME_TICKS,
      duration: FRAME_TICKS,
      isKey: true,
    }))

    const track = {
      // Fonts are drawn for it, so a larger picture has no more details.
      ...PICTURE,
      codec: '',
      description: new Uint8Array(),
      timescale: TIMESCALE,
      samples,
    }

    return {
      video: {
        file: new File([], logName),
        video: track,
        audio: null,
        cameraData: null,
        duration: count / FRAMERATE,
        createdAt: null,
      },
      label: `${label}, ${formatTime(to - from)}`,
      start: from - start,
      // The clips go by the clock of the log.
      rate: 1 / clockRate,
    }
  }

  return [
    ...flights.map(({ armed, disarmed }, i) =>
      createClip(flights.length > 1 ? `Flight ${i + 1}` : 'Flight', armed, disarmed),
    ),
    createClip('Whole log', start, end),
  ]
}
