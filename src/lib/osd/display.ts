import { ANALOG_TILE, GLYPHS_PER_PAGE } from '../font/types'

export interface Grid {
  columns: number
  rows: number
}

export interface Area extends Grid {
  x: number
  y: number
}

/** The picture all sizes below refer to. */
export const PICTURE = { width: 1920, height: 1080 }

/** Widths of the camera image on the picture. */
export const CAMERAS = [
  { id: 'wide', label: '16:9', width: 1920 },
  { id: 'standard', label: '4:3', width: 1440 },
] as const

export type CameraId = (typeof CAMERAS)[number]['id']

/** The signal of an analog camera, which decides how many rows fit. */
export type VideoSystem = 'pal' | 'ntsc'

/** How goggles place characters on the picture. */
export interface Display extends Grid {
  left: number
  top: number
  cellWidth: number
  cellHeight: number
  /** The coordinates of the flight controller that are visible. */
  visible: Area
  /** Texts start further to the right than told, but keep the distance between characters. */
  isStretched?: boolean
  /** Only for the OSD chips of analog video. */
  video?: VideoSystem
}

type DisplayOptions = Pick<Display, 'columns' | 'rows'> & Partial<Display>

export const createDisplay = (options: DisplayOptions): Display => {
  const { columns, rows, cellWidth = 36, cellHeight = 54 } = options

  return {
    cellWidth,
    cellHeight,
    left: (PICTURE.width - columns * cellWidth) / 2,
    top: (PICTURE.height - rows * cellHeight) / 2,
    visible: { x: 0, y: 0, columns, rows },
    ...options,
  }
}

export const HD_53 = createDisplay({ columns: 53, rows: 20 })

const ANALOG_COLUMNS = 30

const VIDEO: Record<VideoSystem, { rows: number; lines: number }> = {
  pal: { rows: 16, lines: 288 },
  ntsc: { rows: 13, lines: 240 },
}

export const cameraWidth = (camera: CameraId) => CAMERAS.find(({ id }) => id === camera)!.width

/** The chip adds the characters to the video itself, so they are as wide as the camera image. */
export function createAnalogDisplay(video: VideoSystem, camera: CameraId, shift = { x: 0, y: 0 }) {
  const { rows, lines } = VIDEO[video]
  const pixelWidth = cameraWidth(camera) / (ANALOG_COLUMNS * ANALOG_TILE.width)
  const pixelHeight = PICTURE.height / lines

  const display = createDisplay({
    columns: ANALOG_COLUMNS,
    rows,
    cellWidth: ANALOG_TILE.width * pixelWidth,
    cellHeight: ANALOG_TILE.height * pixelHeight,
    video,
  })

  return {
    ...display,
    left: display.left + shift.x * pixelWidth,
    top: display.top + shift.y * pixelHeight,
  }
}

/** A text that a flight controller sends to the goggles. */
export interface Write {
  x: number
  y: number
  /** Font page. */
  page: number
  /** One character per glyph code. */
  text: string
}

export interface DrawnElement<Id extends string = string> {
  id: Id
  writes: Write[]
}

export interface Cell<Id extends string = string> {
  id: Id
  /** Index in the font. */
  glyph: number
}

const SPACE = 0x20
/** Longer than any row, to keep a position in one number. */
export const LINE = 0x100

export const contains = (area: Area, x: number, y: number) =>
  x >= area.x && x < area.x + area.columns && y >= area.y && y < area.y + area.rows

/** From scalerX of hdzero-goggle. */
export const STRETCH = 427 / 256
const stretch = (x: number) => Math.floor(x * STRETCH)

export function* writtenGlyphs({ writes }: DrawnElement) {
  for (const { x, y, page, text } of writes) {
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i)

      yield { x: x + i, y, start: x, glyph: page * GLYPHS_PER_PAGE + code, isBlank: code === SPACE }
    }
  }
}

/** Returns the glyphs by their position on the display, which is y * columns + x. */
export function placeGlyphs<Id extends string>(drawn: DrawnElement<Id>[], display: Display) {
  const { columns, visible, isStretched } = display
  const sent = new Map<number, Cell<Id>>()
  const starts = new Set<number>()

  for (const element of drawn) {
    for (const { x, y, start, glyph } of writtenGlyphs(element)) {
      if (!contains(visible, x, y)) {
        continue
      }

      sent.set(y * LINE + x, { id: element.id, glyph })
      starts.add(y * LINE + start)
    }
  }

  const placed = new Map<number, Cell<Id>>()

  if (!isStretched) {
    for (const [position, cell] of sent) {
      placed.set(Math.floor(position / LINE) * columns + (position % LINE), cell)
    }

    return placed
  }

  for (let y = 0; y < visible.rows; y++) {
    let next = 0

    for (let x = 0; x < visible.columns; x++) {
      if (starts.has(y * LINE + x)) {
        next = stretch(x)
      }

      const cell = sent.get(y * LINE + x)

      if (cell && next < columns) {
        placed.set(y * columns + next, cell)
      }

      next++
    }
  }

  return placed
}
