import { clamp } from '../numbers'

import { frameSize, type Size, type VideoFrameLayout } from './frame'

/** The height of a wide video and the width of a tall one. */
const SHORT_SIDES = [2160, 1440, 1080, 720]
/** Fonts are drawn for Full HD, so a larger OSD has no more details. */
export const MAX_OSD_SIDE = 1080
/** Encoders do not take wider videos. */
const MAX_WIDTH = 4096

const FRAME_STEPS = [1, 2, 4]
const MIN_FRAMERATE = 23

const QUALITIES = [
  { id: 'same', label: 'Like the original', rate: 1 },
  { id: 'medium', label: 'Medium', rate: 0.4 },
] as const

export type QualityId = (typeof QUALITIES)[number]['id']

const MIN_BITRATE = 8e6
const MAX_BITRATE = 150e6

export const megabits = (bitrate: number) => `${Math.round(bitrate / 1e6)} Mbps`

export const megabytes = (bytes: number) =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : `${Math.ceil(bytes / 1e6)} MB`

/** The first size keeps the pixels of the video if it can, and the others are usual sizes below it. */
export function sizesOf(track: Size, { aspect, video }: VideoFrameLayout, maxSide = Infinity) {
  const toHeight = (side: number) => side / Math.min(1, aspect)
  const height = Math.min(track.height / video.height, toHeight(maxSide))
  const maxWidth = video.width === 1 ? Math.max(MAX_WIDTH, track.width) : MAX_WIDTH

  const sizes = [height, ...SHORT_SIDES.map(toHeight)]
    .filter((item) => item <= height)
    .map((item) => frameSize(aspect, item))
    .filter(({ width }) => width <= maxWidth)

  const usable = sizes.length > 0 ? sizes : [frameSize(aspect, MAX_WIDTH / aspect)]
  const unique = new Map(usable.map((size) => [String(size.height), size]))

  return [...unique].map(([id, size]) => ({
    ...size,
    id,
    label: `${size.width} × ${size.height}`,
  }))
}

export const frameRatesOf = (framerate: number) =>
  FRAME_STEPS.filter((step) => step === 1 || framerate / step >= MIN_FRAMERATE).map((step) => ({
    id: String(step),
    label: `${Math.round(framerate / step)} fps`,
    framerate: framerate / step,
    // Fewer frames need fewer bytes, but there is more movement between them.
    rate: step ** -0.6,
  }))

/** The bitrate is for a video that looks like the original with other settings. */
export const qualitiesOf = (originalBitrate: number) =>
  QUALITIES.map(({ id, label, rate }) => {
    const bitrate = Math.round(clamp(originalBitrate * rate, MIN_BITRATE, MAX_BITRATE))

    return { id, label: `${label}, ${megabits(bitrate)}`, bitrate }
  })

export function describeWait(seconds: number) {
  const minutes = Math.round(seconds / 60)

  if (seconds < 55) {
    return `${Math.max(1, Math.ceil(seconds / 5)) * 5} s`
  }

  return minutes < 60
    ? `${Math.max(1, minutes)} min`
    : `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}
