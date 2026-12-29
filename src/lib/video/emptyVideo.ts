import { PICTURE } from '../osd/display'

import type { Video } from './readVideo'

interface FrameTimes {
  timescale: number
  /** Ticks. */
  frameLength: number
}

/** 60 frames in a second. */
const USUAL_TIMES: FrameTimes = { timescale: 60_000, frameLength: 1000 }

/** Makes a video with empty frames, for the OSD without a video. */
export function createEmptyVideo(name: string, seconds: number, times = USUAL_TIMES): Video {
  const { timescale, frameLength } = times
  const count = Math.max(1, Math.floor((seconds * timescale) / frameLength))

  const samples = Array.from({ length: count }, (_, i) => ({
    offset: 0,
    size: 0,
    time: i * frameLength,
    duration: frameLength,
    isKey: true,
  }))

  return {
    file: new File([], name),
    video: {
      // Fonts are drawn for it, so a larger picture has no more details.
      ...PICTURE,
      codec: '',
      description: new Uint8Array(),
      timescale,
      samples,
    },
    audio: null,
    cameraData: null,
    duration: (count * frameLength) / timescale,
    createdAt: null,
  }
}
