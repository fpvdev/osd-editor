import { PICTURE } from '../osd/display'

export interface Size {
  width: number
  height: number
}

export interface Rect extends Size {
  left: number
  top: number
}

/** What the saved video shows of the camera image and of the picture in the goggles. */
export const FRAMES = [
  { id: 'video', label: 'Original' },
  { id: 'fill', label: 'Crop to 16:9' },
  { id: 'goggles', label: '16:9 with black bars' },
  { id: 'crop', label: 'Custom crop' },
] as const

export type FrameId = (typeof FRAMES)[number]['id']

/** Rectangles are parts of the frame, and can go beyond it. */
export interface VideoFrameLayout {
  /** Width to height. */
  aspect: number
  video: Rect
  /** The picture that the OSD belongs to. */
  picture: Rect
}

const WIDE = PICTURE.width / PICTURE.height
const WHOLE: Rect = { left: 0, top: 0, width: 1, height: 1 }

const isWide = ({ width, height }: Size) => Math.abs(width / height - WIDE) < 0.01

/** Videos of the same shape as the picture in the goggles always fill it. */
export const framesFor = (video: Size) =>
  isWide(video) ? FRAMES.filter(({ id }) => id === 'video' || id === 'crop') : FRAMES

/** The saved video is 16:9 until another frame is chosen. */
export const usualFrame = (video: Size): FrameId => (isWide(video) ? 'video' : 'fill')

const centered = (width: number, height: number): Rect => ({
  left: (1 - width) / 2,
  top: (1 - height) / 2,
  width,
  height,
})

/** The largest place with the aspect inside of the frame, or the smallest one that covers it. */
export function place(aspect: number, frame: number, isCovering = false) {
  const isWidthFull = aspect > frame !== isCovering

  return isWidthFull ? centered(1, frame / aspect) : centered(aspect / frame, 1)
}

/** The smallest rectangle with both inside. */
export function joinRects(a: Rect | null, b: Rect): Rect {
  if (!a) {
    return b
  }

  const left = Math.min(a.left, b.left)
  const top = Math.min(a.top, b.top)

  return {
    left,
    top,
    width: Math.max(a.left + a.width, b.left + b.width) - left,
    height: Math.max(a.top + a.height, b.top + b.height) - top,
  }
}

/** Adds an edge of whole pixels around a rectangle, but not outside of the picture. */
export function growRect(rect: Rect, edge: number, picture: Size): Rect {
  const left = Math.max(0, Math.floor(rect.left) - edge)
  const top = Math.max(0, Math.floor(rect.top) - edge)
  const right = Math.min(picture.width, Math.ceil(rect.left + rect.width) + edge)
  const bottom = Math.min(picture.height, Math.ceil(rect.top + rect.height) + edge)

  return { left, top, width: right - left, height: bottom - top }
}

const isTouching = (a: Rect, b: Rect) =>
  a.left <= b.left + b.width &&
  b.left <= a.left + a.width &&
  a.top <= b.top + b.height &&
  b.top <= a.top + a.height

/** Joins the rectangles that touch, until all of them stand apart. */
export function joinTouching(rects: Rect[]) {
  const apart: Rect[] = []

  for (const rect of rects) {
    let joined = rect
    let i = apart.findIndex((other) => isTouching(joined, other))

    while (i !== -1) {
      joined = joinRects(joined, apart[i])
      apart.splice(i, 1)
      i = apart.findIndex((other) => isTouching(joined, other))
    }

    apart.push(joined)
  }

  return apart
}

/** Moves the edges of a rectangle to its middle by a part of its size. */
const inset = ({ left, top, width, height }: Rect, part: number): Rect => ({
  left: left + width * part,
  top: top + height * part,
  width: width * (1 - 2 * part),
  height: height * (1 - 2 * part),
})

interface FrameOptions {
  id: FrameId
  /** Of the video. */
  size: Size
  /** A part of the picture in the goggles. It makes the OSD smaller. */
  margin: number
  /** The part of the video that is kept by a custom crop. */
  crop: Rect | null
}

export function layoutFrame({ id, size, margin, crop }: FrameOptions): VideoFrameLayout {
  const aspect = size.width / size.height

  if (id === 'crop' && crop) {
    const { left, top, width, height } = crop
    const cropAspect = (aspect * width) / height

    return {
      aspect: cropAspect,
      video: { left: -left / width, top: -top / height, width: 1 / width, height: 1 / height },
      picture: inset(place(WIDE, cropAspect), margin),
    }
  }

  if (isWide(size) || id === 'video') {
    const picture = isWide(size) ? WHOLE : place(WIDE, aspect)

    return { aspect, video: WHOLE, picture: inset(picture, margin) }
  }

  return { aspect: WIDE, video: place(aspect, WIDE, id === 'fill'), picture: inset(WHOLE, margin) }
}

/** Encoders need even sizes. */
const even = (value: number) => Math.round(value / 2) * 2

export const frameSize = (aspect: number, height: number): Size => ({
  width: even(height * aspect),
  height: even(height),
})

export const percentRect = ({ left, top, width, height }: Rect) => ({
  left: `${left * 100}%`,
  top: `${top * 100}%`,
  width: `${width * 100}%`,
  height: `${height * 100}%`,
})

export const scaleRect = ({ left, top, width, height }: Rect, size: Size): Rect => ({
  left: left * size.width,
  top: top * size.height,
  width: width * size.width,
  height: height * size.height,
})
