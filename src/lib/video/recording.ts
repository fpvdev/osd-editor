import type { Clip } from './clips'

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
