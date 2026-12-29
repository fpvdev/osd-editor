import { compareNames } from '../fileName'

import type { Video } from './readVideo'

/** Cameras write the time in whole seconds and need a moment between two files. */
const CLOSE_SECONDS = 3

/** Compared with the gyroscope, DJI O4 takes 60 frames in a second and writes 59.94. */
const NTSC = 1.001
const NTSC_TOLERANCE = 0.002

/** One of the files that a recording is divided into. */
export interface Clip {
  video: Video
  label: string
  /** Seconds since the first file began. */
  start: number
  /** How many real seconds are in a second of the file. */
  rate: number
}

/** Where a clip begins when the clips are played in a row. */
export const startOf = (clips: Clip[], index: number) =>
  clips.slice(0, index).reduce((sum, { video }) => sum + video.duration, 0)

function rateOf({ video }: Video) {
  const framerate = (video.timescale / video.samples[0].duration) * NTSC
  const isNtsc = Math.abs(framerate - Math.round(framerate)) < NTSC_TOLERANCE

  return isNtsc ? 1 / NTSC : 1
}

const compare = (a: Video, b: Video) =>
  (a.createdAt ?? 0) - (b.createdAt ?? 0) || compareNames(a.file.name, b.file.name)

/** Puts the files in order. Air units begin a new file right where the previous one ends. */
export function joinClips(videos: Video[]): Clip[] {
  const clips: Clip[] = []

  for (const [i, video] of videos.toSorted(compare).entries()) {
    const previous = clips.at(-1)
    const label = `Part ${i + 1}`

    if (!previous) {
      clips.push({ video, label, start: 0, rate: rateOf(video) })
      continue
    }

    const length = previous.video.duration
    const passed = (video.createdAt ?? 0) - (previous.video.createdAt ?? 0)
    const isNext = passed <= 0 || Math.abs(passed - length) < CLOSE_SECONDS

    clips.push({
      video,
      label,
      start: previous.start + (isNext ? length : passed),
      rate: rateOf(video),
    })
  }

  return clips
}
