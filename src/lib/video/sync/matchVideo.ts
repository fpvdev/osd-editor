import type { FlightLog } from '../../ardupilot/log/flightLog'
import { decodeFrames } from '../decode'
import type { Size } from '../frame'
import { framerateOf, type Range } from '../pieces'
import type { Video } from '../readVideo'

import { readCameraRolls } from './cameraMotion'
import { findStart, PER_SECOND, type LogMotion, type Roll } from './findStart'
import { createRotationMeter } from './rotation'

/** Rolls are measured in a small image, which has enough details for it. */
const WIDTH = 192
const FRAMERATE = 30
const PART_SECONDS = 8
/** Where the parts are in the video. More of them are taken until the match is clear. */
const PARTS = [0.3, 0.7, 0.5, 0.15, 0.85, 0.4, 0.6]
const FIRST_PARTS = 2

/** Seconds between the angles that a speed is counted from. */
const SPEED_SPAN = 0.1
const TURN = 2 * Math.PI

function readMotion({ start, end, rollAt }: FlightLog): LogMotion {
  const speedAt = (time: number) => {
    const change = rollAt(time + SPEED_SPAN / 2) - rollAt(time - SPEED_SPAN / 2)

    return (change - TURN * Math.round(change / TURN)) / SPEED_SPAN
  }

  const length = Math.ceil((end - start) * PER_SECOND)

  return { start, speeds: Float32Array.from({ length }, (_, i) => speedAt(start + i / PER_SECOND)) }
}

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

export interface VideoMatch {
  /** The time of the log when the video begins. */
  start: number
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

async function matchCamera({ file, cameraData }: Video, motion: LogMotion, options: MatchOptions) {
  const rolls = cameraData?.samples.length
    ? await readCameraRolls(file, cameraData, options.signal)
    : []

  return findStart(rolls, motion, options.rate)
}

async function matchPicture(video: Video, motion: LogMotion, options: MatchOptions) {
  const { rate, onProgress, signal } = options
  const isShort = video.duration < PART_SECONDS * PARTS.length
  const length = isShort ? video.duration : PART_SECONDS
  const parts = isShort ? [0] : PARTS
  const rolls: Roll[] = []

  for (const [i, part] of parts.entries()) {
    const from = (video.duration - length) * part

    const measured = await measureRolls({
      video,
      range: { from, to: from + length },
      signal,
      onProgress: (done) => onProgress((i + done) / parts.length),
    })

    rolls.push(...measured)

    const start = isShort || i + 1 >= FIRST_PARTS ? findStart(rolls, motion, rate) : null

    if (start !== null) {
      return start
    }
  }

  return null
}

/**
 * Finds the place of the video in the log, or null when nothing fits clearly.
 * Some cameras save their own motion. Otherwise it is measured in the picture.
 */
export async function matchVideo(options: MatchOptions): Promise<VideoMatch | null> {
  const { video, flight } = options
  const motion = readMotion(flight)

  const cameraStart = await matchCamera(video, motion, options)

  if (cameraStart !== null) {
    return { start: cameraStart, source: 'gyroscope' }
  }

  const pictureStart = await matchPicture(video, motion, options)

  return pictureStart === null ? null : { start: pictureStart, source: 'picture' }
}
