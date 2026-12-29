import type { LogSpan } from '../log/flightPath'

import type { Clip } from './clips'
import type { ClipCut } from './pieces'

/** How the log is put to the video. */
export interface Timing {
  /** By how many seconds the OSD is later than expected. */
  shift: number
  /** By which part the clock of the log is faster than expected. */
  drift: number
}

export const NO_SHIFT: Timing = { shift: 0, drift: 0 }

/** Seconds of the log in one of a clip. */
export const logRate = ({ rate }: Clip, clockRate: number) => rate * clockRate

/** When a recording begins, if one of its clips begins at a time of the log. */
export const recordingStartOf = (clip: Clip, clockRate: number, clipStart: number) =>
  clipStart - clip.start * logRate(clip, clockRate)

/** Converts the seconds of the clips into the time of the log and back. */
export const placeRecording = (recordingStart: number, clockRate: number) => ({
  logTimeOf: (clip: Clip, time: number) =>
    recordingStart + (clip.start + time) * logRate(clip, clockRate),
  clipTimeOf: (clip: Clip, logTime: number) =>
    (logTime - recordingStart) / logRate(clip, clockRate) - clip.start,
})

type Recording = ReturnType<typeof placeRecording>

/** The time of the log from the start of the first cut to the end of the last one. */
export function spanOf({ logTimeOf }: Recording, cuts: ClipCut[]): LogSpan {
  const first = cuts[0]
  const last = cuts[cuts.length - 1]

  return { from: logTimeOf(first.clip, first.from), to: logTimeOf(last.clip, last.to) }
}
