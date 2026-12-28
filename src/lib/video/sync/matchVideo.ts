import type { FlightLog } from '../../log/flightLog'
import { decodeFrames } from '../decode'
import type { Size } from '../frame'
import { framerateOf, type Range } from '../pieces'
import type { Video } from '../readVideo'

import { readCameraRolls } from './cameraMotion'
import type { LogMotion, Roll } from './findStart'
import { findPlace, followClock, type FoundPlace, type Place } from './followClock'
import { readMotions } from './logMotion'
import { createRotationMeter } from './rotation'

/** Rolls are measured in a small image, which has enough details for it. */
const WIDTH = 192
const FRAMERATE = 30
const PART_SECONDS = 8
/** Where the parts are in the video. More of them are taken until the match is clear. */
const PARTS = [0.3, 0.7, 0.5, 0.15, 0.85, 0.4, 0.6]
const FIRST_PARTS = 2
/** They show how the clocks of the video and of the log go apart. */
const EDGES = [0.15, 0.85]

interface PartOptions {
  video: Video
  range: Range
  onProgress: (part: number) => void
  signal: AbortSignal
}

async function measureRolls({ video, range, onProgress, signal }: PartOptions) {
  const { width, height } = video.video
  const size: Size = { width: WIDTH, height: Math.round((WIDTH * height) / width) }
  const context = new OffscreenCanvas(size.width, size.height).getContext('2d', { alpha: false })!
  const step = Math.max(1, Math.round(framerateOf(video) / FRAMERATE))
  const measure = createRotationMeter(size)
  const rolls: Roll[] = []
  let index = 0
  let previous = 0

  context.imageSmoothingQuality = 'high'

  await decodeFrames({
    video,
    range,
    signal,
    onFrame: (frame, time) => {
      if (index++ % step !== 0) {
        return
      }

      context.drawImage(frame, 0, 0, size.width, size.height)

      const { data } = context.getImageData(0, 0, size.width, size.height)
      const rotation = measure(data)

      if (rotation !== null && time > previous) {
        rolls.push({ time: (time + previous) / 2, speed: rotation / (time - previous) })
      }

      previous = time
      onProgress((time - range.from) / (range.to - range.from))
    },
  })

  return rolls
}

/** Where the turns of the camera were taken from. */
export type MatchSource = 'gyroscope' | 'picture'

export interface VideoMatch extends Place {
  source: MatchSource
}

interface MatchOptions {
  video: Video
  flight: FlightLog
  /** Seconds of the log in one of the video. */
  rate: number
  onProgress: (part: number) => void
  signal: AbortSignal
}

async function matchCamera(
  { file, cameraData }: Video,
  motions: LogMotion[],
  { rate, signal }: MatchOptions,
) {
  if (!cameraData?.samples.length) {
    return null
  }

  const search = { rolls: await readCameraRolls(file, cameraData, signal), motions, rate }
  const place = findPlace(search)

  return place && followClock(place, search)
}

async function matchPicture(video: Video, motions: LogMotion[], options: MatchOptions) {
  const { rate, onProgress, signal } = options
  const isShort = video.duration < PART_SECONDS * PARTS.length
  const length = isShort ? video.duration : PART_SECONDS
  const parts = isShort ? [0] : PARTS
  const search = { rolls: [] as Roll[], motions, rate }
  let place: FoundPlace | null = null

  for (const [i, part] of parts.entries()) {
    const isNeeded = !place || EDGES.includes(part)

    if (!isNeeded) {
      continue
    }

    const from = (video.duration - length) * part

    const measured = await measureRolls({
      video,
      range: { from, to: from + length },
      signal,
      onProgress: (done) => onProgress((i + done) / parts.length),
    })

    search.rolls.push(...measured)

    if (isShort || i + 1 >= FIRST_PARTS) {
      place ??= findPlace(search)
    }
  }

  return place && followClock(place, search)
}

/**
 * Finds the place of the video in the log, or null when nothing fits clearly.
 * Some cameras save their own motion. Otherwise it is measured in the picture.
 */
export async function matchVideo(options: MatchOptions): Promise<VideoMatch | null> {
  const { video, flight } = options
  const motions = readMotions(flight)
  const camera = await matchCamera(video, motions, options)

  if (camera) {
    return { ...camera, source: 'gyroscope' }
  }

  const picture = await matchPicture(video, motions, options)

  return picture && { ...picture, source: 'picture' }
}
