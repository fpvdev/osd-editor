import { withoutExtension } from '../fileName'
import type { Clip } from '../video/clips'
import { framerateOf } from '../video/pieces'

import { COUNTED_FRAMERATE, type Recording } from './readRecording'

export interface OpenedRecording {
  name: string
  recording: Recording
}

/** Seconds that the last frame stays, as goggles make pauses when nothing changes. */
const HOLD = 5

const baseName = (name: string) => withoutExtension(name).toLowerCase()

/**
 * Finds the recordings of the clips by their names. When all of them are renamed, the files belong
 * together in their order.
 */
export function placeRecordings(clips: Clip[], recordings: OpenedRecording[]) {
  const named = clips.map((clip) =>
    recordings.findIndex(({ name }) => baseName(name) === baseName(clip.video.file.name)),
  )

  const isInOrder =
    clips.length === recordings.length && named.every((recordingIndex) => recordingIndex === -1)

  const places = new Map(
    clips.map((clip, i) => {
      const index = isInOrder ? i : named[i]
      const isCounted = recordings[index]?.recording.isCountedInFrames
      const rate = isCounted ? framerateOf(clip.video) / COUNTED_FRAMERATE : 1

      return [clip, { index, rate }]
    }),
  )

  return {
    /** The number of the recording for a clip, or -1. */
    indexOf: (clip: Clip) => places.get(clip)!.index,
    /** What is shown at a second of a clip, or null when nothing was recorded. */
    osdAt: (clip: Clip, time: number) => {
      const { index, rate } = places.get(clip)!
      const last = recordings[index]?.recording.times.at(-1)
      const recordedTime = time * rate

      return last === undefined || recordedTime < 0 || recordedTime > last + HOLD
        ? null
        : { screen: index, logTime: recordedTime }
    },
  }
}
