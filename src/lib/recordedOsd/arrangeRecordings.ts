import { gridLabel } from '../osd/model'
import type { Firmware } from '../symbols'

import { createMeanings } from './meanings'
import type { OpenedRecording } from './placeRecordings'
import type { Recording } from './readRecording'
import { splitElements, type RecordedScreen } from './splitElements'

/** Its icons are the most usual ones. */
export const USUAL_FIRMWARE: Firmware = 'betaflight'

/** A recording with its frames divided into elements. */
export interface ArrangedRecording extends Recording {
  screens: RecordedScreen[]
  /** The number of the screen that a frame has. */
  screenOf: (frame: number) => number
}

const framesOf = ({ times, glyphsOf }: Recording) => times.map((_, frame) => glyphsOf(frame))

const layoutKey = ({ firmware, display }: Recording) => `${firmware} ${gridLabel(display)}`

/** Divides the parts of a flight together, so that they have the same elements. */
export function arrangeRecordings(opened: OpenedRecording[]): ArrangedRecording[] {
  const recordings = opened.map(({ recording }) => recording)
  const arranged = new Map<Recording, ArrangedRecording>()

  for (const key of new Set(recordings.map(layoutKey))) {
    const parts = recordings.filter((recording) => layoutKey(recording) === key)
    const { firmware, display } = parts[0]
    const meanings = createMeanings(firmware ?? USUAL_FIRMWARE)
    const { screens, screenOfFrame } = splitElements(
      parts.flatMap(framesOf),
      display,
      meanings,
      key,
    )
    let start = 0

    for (const part of parts) {
      const first = start

      arranged.set(part, {
        ...part,
        screens,
        screenOf: (frame) => screenOfFrame[first + frame],
      })

      start += part.times.length
    }
  }

  return recordings.map((recording) => arranged.get(recording)!)
}
