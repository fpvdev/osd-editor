import type { ModeSpan } from '../ardupilot/log/modes'

import { startOf, type Clip } from './clips'

/** How far from each other two parts of the same mode can be. In seconds. */
const NEAR = 0.1

/** Finds the flight modes in clips that are played in a row. */
export function modesInClips(
  clips: Clip[],
  modes: ModeSpan[],
  /** Seconds of the clip at a time of the log. */
  timeIn: (clip: Clip, logTime: number) => number,
) {
  const spans = clips.flatMap((clip, i) => {
    const start = startOf(clips, i)

    return modes
      .map((mode) => ({
        ...mode,
        from: start + Math.max(0, timeIn(clip, mode.from)),
        to: start + Math.min(clip.video.duration, timeIn(clip, mode.to)),
      }))
      .filter(({ from, to }) => to > from)
  })

  const joined: ModeSpan[] = []

  for (const span of spans) {
    const previous = joined.at(-1)

    if (previous?.name === span.name && span.from - previous.to < NEAR) {
      previous.to = span.to
    } else {
      joined.push(span)
    }
  }

  return joined
}
