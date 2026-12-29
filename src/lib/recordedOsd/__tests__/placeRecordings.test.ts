import { expect, it } from 'vitest'

import { HD_53 } from '../../osd/display'
import { createEmptyVideo } from '../../video/emptyVideo'
import { placeRecordings } from '../placeRecordings'

const createClip = (name: string) => ({
  video: createEmptyVideo(name, 10),
  label: name,
  start: 0,
  rate: 1,
})

const createOpened = (name: string) => ({
  name,
  recording: {
    firmware: null,
    display: HD_53,
    times: [0],
    isCountedInFrames: false,
    glyphsOf: () => new Uint16Array(),
  },
})

function placesOf(clipNames: string[], names: string[]) {
  const clips = clipNames.map(createClip)
  const places = placeRecordings(clips, names.map(createOpened))

  return clips.map((clip) => places.indexOf(clip))
}

it('finds the recordings of clips by their names, or by their order when all are renamed', () => {
  expect(placesOf(['b.mp4', 'a.mp4'], ['a.osd', 'b.osd'])).toEqual([1, 0])
  expect(placesOf(['one.mp4', 'two.mp4'], ['a.osd', 'b.osd'])).toEqual([0, 1])
  expect(placesOf(['a.mp4', 'two.mp4'], ['a.osd', 'b.osd'])).toEqual([0, -1])
  expect(placesOf(['one.mp4', 'two.mp4'], ['a.osd'])).toEqual([-1, -1])
})
