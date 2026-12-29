import { PICTURE } from '../osd/display'

import type { Video } from './readVideo'

const FRAMERATE = 60
const TIMESCALE = 60_000
const FRAME_TICKS = TIMESCALE / FRAMERATE

/** Makes a video with empty frames, for the OSD without a video. */
export function createEmptyVideo(name: string, seconds: number): Video {
  const count = Math.max(1, Math.floor(seconds * FRAMERATE))

  const samples = Array.from({ length: count }, (_, i) => ({
    offset: 0,
    size: 0,
    time: i * FRAME_TICKS,
    duration: FRAME_TICKS,
    isKey: true,
  }))

  return {
    file: new File([], name),
    video: {
      // Fonts are drawn for it, so a larger picture has no more details.
      ...PICTURE,
      codec: '',
      description: new Uint8Array(),
      timescale: TIMESCALE,
      samples,
    },
    audio: null,
    cameraData: null,
    duration: count / FRAMERATE,
    createdAt: null,
  }
}
