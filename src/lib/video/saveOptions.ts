import { clamp } from '../numbers'

import { frameSize, type Size, type VideoFrameLayout } from './frame'

/** The height of a wide video and the width of a tall one. */
const SHORT_SIDES = [2160, 1440, 1080, 720]
/** Fonts are drawn for Full HD, so a larger OSD has no more details. */
const OSD_SIDES = [1080, 720]
/** Encoders do not take wider videos. */
const MAX_WIDTH = 4096

const FRAME_STEPS = [1, 2, 4]
const MIN_FRAMERATE = 23
/** The usual ones of video editors. */
const OSD_FRAMERATES = [60, 30]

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

export const describeSize = ({ width, height }: Size) => `${width} × ${height}`

/** The height of a picture by its shorter side. */
const heightOf = (side: number, aspect: number) => side / Math.min(1, aspect)

/** The first size keeps the pixels of the video if it can, and the others are usual sizes below it. */
export function videoSizes(track: Size, { aspect, video }: VideoFrameLayout) {
  const height = track.height / video.height
  const maxWidth = video.width === 1 ? Math.max(MAX_WIDTH, track.width) : MAX_WIDTH

  const sizes = [height, ...SHORT_SIDES.map((side) => heightOf(side, aspect))]
    .filter((item) => item <= height)
    .map((item) => frameSize(aspect, item))
    .filter(({ width }) => width <= maxWidth)

  const usable = sizes.length > 0 ? sizes : [frameSize(aspect, MAX_WIDTH / aspect)]
  const unique = new Map(usable.map((size) => [String(size.height), size]))

  return [...unique].map(([id, size]) => ({
    ...size,
    id,
    label: describeSize(size),
  }))
}

/** The OSD can be drawn in any size. Without a video there is nothing to match. */
export function osdSizes(track: Size, layout: VideoFrameLayout, hasVideo: boolean) {
  const { aspect } = layout
  const [matching] = videoSizes(track, layout)

  const usual = OSD_SIDES.map((side) => {
    const size = frameSize(aspect, heightOf(side, aspect))

    return { ...size, id: `osd-${side}`, label: describeSize(size) }
  })

  return hasVideo
    ? [{ ...matching, id: 'match', label: `Match video (${matching.label})` }, ...usual]
    : usual
}

/** A larger OSD than the fonts are drawn for only makes a larger file. */
export const suggestedOsdSize = <T extends Size>(sizes: T[]) =>
  sizes.find(({ width, height }) => Math.min(width, height) <= OSD_SIDES[0])!

export interface FrameRate {
  id: string
  label: string
  /** Null for the same frames as in the video. */
  framerate: number | null
}

export const describeFramerate = (framerate: number) => `${Number(framerate.toFixed(2))} fps`

/** Leaves some of the frames out, as new ones cannot be made. */
export const videoFrameRates = (framerate: number) =>
  FRAME_STEPS.filter((step) => step === 1 || framerate / step >= MIN_FRAMERATE).map(
    (step): FrameRate => ({
      id: String(step),
      label: describeFramerate(framerate / step),
      framerate: step === 1 ? null : framerate / step,
    }),
  )

/** The OSD can be drawn for any moment. Without a video there is nothing to match. */
export const osdFrameRates = (videoFramerate: number | null): FrameRate[] => [
  ...(videoFramerate === null
    ? []
    : [
        {
          id: 'match',
          label: `Match video (${describeFramerate(videoFramerate)})`,
          framerate: null,
        },
      ]),
  ...OSD_FRAMERATES.map((framerate) => ({
    id: `osd-${framerate}`,
    label: describeFramerate(framerate),
    framerate,
  })),
]

/** Fewer frames need fewer bytes, but there is more movement between them. */
export const bitrateForFrames = (part: number) => part ** 0.6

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
