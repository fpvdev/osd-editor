import { createDisplay, HD_53, type Display, type Grid } from '../osd/display'
import { HD_60, WTFOS_50, WTFOS_60 } from '../osd/goggles'
import { symbolCode, type Firmware } from '../symbols'
import { ParamsError } from '../values'

import type { Glyphs } from './groupFrames'
import { risingTimes } from './risingTimes'

/** The OSD that goggles save next to their video, as it was on the screen. */
export interface Recording {
  /** Whose symbols it has. Null when the file does not tell. */
  firmware: Firmware | null
  display: Display
  /** When the frames were shown, in seconds since the video began. */
  times: number[]
  /** The time was counted in frames of the video. The times are right for 60 of them in a second. */
  isCountedInFrames: boolean
  glyphsOf: (frame: number) => Glyphs
}

export const COUNTED_FRAMERATE = 60

const FIRMWARE_IDS: Record<string, Firmware> = {
  BTFL: 'betaflight',
  INAV: 'inav',
  ARDU: 'ardupilot',
}

const SPACE = 0x20
const MAX_COLUMNS = 100
/** No battery lasts longer. */
const MAX_SECONDS = 5 * 3600

const contains = (grid: Grid, { columns, rows }: Grid) =>
  grid.columns >= columns && grid.rows >= rows

interface Frames {
  times: number[]
  /** Where the characters of the frames begin in the file. */
  offsets: number[]
  /** Finds a character among those of a frame. */
  indexOf: (x: number, y: number) => number
}

function readText(view: DataView, start: number, length: number) {
  const bytes = new Uint8Array(view.buffer, start, length)

  return String.fromCharCode(...bytes.filter(Boolean))
}

/** Leaves out the frames of a damaged file. Their times do not go on from the others. */
function withoutDamage({ times, offsets, indexOf }: Frames): Frames {
  const possible = [...times.keys()].filter((i) => times[i] < MAX_SECONDS)
  const kept = risingTimes(possible.map((i) => times[i])).map((i) => possible[i])

  return {
    times: kept.map((i) => times[i]),
    offsets: kept.map((i) => offsets[i]),
    indexOf,
  }
}

const readGlyph = (
  view: DataView,
  { offsets, indexOf }: Frames,
  frame: number,
  x: number,
  y: number,
) => view.getUint16(offsets[frame] + indexOf(x, y) * 2, true)

const isBlank = (firmware: Firmware | null, glyph: number) =>
  glyph === 0 || symbolCode(firmware ?? 'betaflight', glyph) === SPACE

/** Reads frames of a grid that can be larger than the shown one. */
function glyphsReader(
  view: DataView,
  frames: Frames,
  firmware: Firmware | null,
  { columns, rows }: Grid,
  shown: Grid,
) {
  return (frame: number) => {
    const glyphs = new Uint16Array(shown.columns * shown.rows)

    for (let y = 0; y < Math.min(rows, shown.rows); y++) {
      for (let x = 0; x < Math.min(columns, shown.columns); x++) {
        const glyph = readGlyph(view, frames, frame, x, y)

        glyphs[y * shown.columns + x] = isBlank(firmware, glyph) ? 0 : glyph
      }
    }

    return glyphs
  }
}

const GOGGLES_HEADER = 40
const USUAL_DISPLAYS = [HD_53, HD_60]

/** The format of Walksnail, which DJI O3 and OpenIPC have too. */
function readGogglesRecording(view: DataView): Recording {
  const columns = view.getUint16(36, true) || HD_53.columns
  const rows = view.getUint16(38, true) || HD_53.rows
  const frameSize = 4 + columns * rows * 2
  // The last frame is not whole when the goggles are switched off too early.
  const count = Math.floor((view.byteLength - GOGGLES_HEADER) / frameSize)

  const starts = Array.from({ length: count }, (_, i) => GOGGLES_HEADER + i * frameSize)

  const frames = withoutDamage({
    times: starts.map((start) => view.getUint32(start, true) / 1000),
    offsets: starts.map((start) => start + 4),
    indexOf: (x, y) => y * columns + x,
  })

  if (columns > MAX_COLUMNS || rows > MAX_COLUMNS || frames.times.length === 0) {
    throw new ParamsError('This OSD file is damaged or has an unknown format.')
  }

  const display =
    USUAL_DISPLAYS.find((usual) => usual.columns === columns && usual.rows === rows) ??
    createDisplay({ columns, rows })

  const firmware = FIRMWARE_IDS[readText(view, 0, 4)] ?? null

  return {
    firmware,
    display,
    times: frames.times,
    isCountedInFrames: false,
    glyphsOf: glyphsReader(view, frames, firmware, display, display),
  }
}

const WTFOS_MARK = 'MSPOSD'
const WTFOS_GRID = { columns: 60, rows: 22 }
const WTFOS_CELLS = WTFOS_GRID.columns * WTFOS_GRID.rows
/** Pixels of msp-osd in one of the picture. */
const WTFOS_SCALE = 1440 / 1920
/** The first version of the format has numbers for the firmwares. */
const WTFOS_FIRMWARES = [null, 'betaflight', 'inav', 'ardupilot'] as const

function readWtfosFrames(view: DataView, start: number): Frames {
  const frames: Frames = {
    times: [],
    offsets: [],
    indexOf: (x, y) => x * WTFOS_GRID.rows + y,
  }

  let position = start

  while (position + 8 + WTFOS_CELLS * 2 <= view.byteLength) {
    frames.times.push(view.getUint32(position, true) / COUNTED_FRAMERATE)
    frames.offsets.push(position + 8)
    position += 8 + view.getUint32(position + 4, true) * 2
  }

  return withoutDamage(frames)
}

/** Finds the smallest grid with all characters of the frames. */
function usedGrid(view: DataView, frames: Frames, firmware: Firmware | null): Grid {
  const used = { columns: 0, rows: 0 }

  for (const frame of frames.offsets.keys()) {
    for (let x = 0; x < WTFOS_GRID.columns; x++) {
      for (let y = 0; y < WTFOS_GRID.rows; y++) {
        const isOutside = x >= used.columns || y >= used.rows

        if (isOutside && !isBlank(firmware, readGlyph(view, frames, frame, x, y))) {
          used.columns = Math.max(used.columns, x + 1)
          used.rows = Math.max(used.rows, y + 1)
        }
      }
    }
  }

  return used
}

/** The format of msp-osd, for DJI goggles with wtfos. */
function readWtfosRecording(view: DataView): Recording {
  const version = view.getUint16(7, true)

  if (version !== 1 && version !== 2) {
    throw new ParamsError('This OSD file is from an unknown version of msp-osd.')
  }

  const frames = readWtfosFrames(view, version === 1 ? 18 : 22)

  if (frames.times.length === 0) {
    throw new ParamsError('This OSD file is empty.')
  }

  const firmware =
    version === 1
      ? (WTFOS_FIRMWARES[view.getUint8(17)] ?? null)
      : (FIRMWARE_IDS[readText(view, 17, 5)] ?? null)

  const written = createDisplay({
    columns: view.getUint8(9),
    rows: view.getUint8(10),
    cellWidth: view.getUint8(11) / WTFOS_SCALE,
    cellHeight: view.getUint8(12) / WTFOS_SCALE,
    left: view.getUint16(13, true) / WTFOS_SCALE,
    top: view.getUint16(15, true) / WTFOS_SCALE,
  })

  // Some goggles write the size of the low resolution although the OSD has the high one.
  const used = usedGrid(view, frames, firmware)
  const display = [written, WTFOS_50, WTFOS_60].find((option) => contains(option, used)) ?? WTFOS_60

  return {
    firmware,
    display,
    times: frames.times,
    isCountedInFrames: true,
    glyphsOf: glyphsReader(view, frames, firmware, WTFOS_GRID, display),
  }
}

/** Reads an .osd file. */
export function readRecording(buffer: ArrayBuffer): Recording {
  if (buffer.byteLength < GOGGLES_HEADER) {
    throw new ParamsError('This OSD file is empty.')
  }

  const view = new DataView(buffer)

  return readText(view, 0, WTFOS_MARK.length) === WTFOS_MARK
    ? readWtfosRecording(view)
    : readGogglesRecording(view)
}
