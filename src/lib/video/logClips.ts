import type { FlightLog } from '../log/flightLog'
import { formatTime } from '../time'

import type { Clip } from './clips'
import { createEmptyVideo } from './emptyVideo'

/** Makes clips for the OSD without a video: one for every flight and one for all. */
export function createLogClips(logName: string, { start, end, flights, clockRate }: FlightLog) {
  const createClip = (label: string, from: number, to: number): Clip => ({
    video: createEmptyVideo(logName, to - from),
    label: `${label}, ${formatTime(to - from)}`,
    start: from - start,
    // The clips go by the clock of the log.
    rate: 1 / clockRate,
  })

  return [
    ...flights.map(({ armed, disarmed }, i) =>
      createClip(flights.length > 1 ? `Flight ${i + 1}` : 'Flight', armed, disarmed),
    ),
    createClip('Whole log', start, end),
  ]
}

/** Goes on after the last clip of a video, with the same frame rate. */
export function createNextClip({ video, start, rate }: Clip, seconds: number): Clip {
  const { timescale, samples } = video.video

  return {
    video: createEmptyVideo('', seconds, { timescale, frameLength: samples[0].duration }),
    label: 'Rest of the log',
    start: start + video.duration,
    rate,
  }
}
