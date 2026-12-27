import { ANALOG_TILE, FontError, GLYPHS_PER_PAGE, type GlyphSet } from './types'

const { width, height } = ANALOG_TILE
const PIXELS_PER_BYTE = 4
const GLYPH_BYTES = (width * height) / PIXELS_PER_BYTE
/** MCM files keep the empty end of the memory of each character. */
const MCM_GLYPH_LINES = 64
const MCM_HEADER = 'MAX7456'
const PAGE_BYTES = GLYPH_BYTES * GLYPHS_PER_PAGE

const BLACK = [0, 0, 0, 255]
const WHITE = [255, 255, 255, 255]
const TRANSPARENT = [0, 0, 0, 0]
/** By the two bits of a pixel. */
const COLORS = [BLACK, TRANSPARENT, WHITE, TRANSPARENT]

function readGlyph(bytes: Uint8Array) {
  const pixels = new Uint8ClampedArray(width * height * 4)

  for (let i = 0; i < width * height; i++) {
    const shift = 6 - (i % PIXELS_PER_BYTE) * 2

    pixels.set(COLORS[(bytes[Math.floor(i / PIXELS_PER_BYTE)] >> shift) & 0b11], i * 4)
  }

  return pixels
}

function readMcm(text: string) {
  const [header, ...lines] = text.trim().split(/\r?\n/)

  if (header.trim() !== MCM_HEADER || !lines.every((line) => /^[01]{8}\s*$/.test(line))) {
    return null
  }

  return Uint8Array.from(
    lines.filter((_, i) => i % MCM_GLYPH_LINES < GLYPH_BYTES),
    (line) => parseInt(line, 2),
  )
}

/** Reads the MCM files of configurators and the BIN files of ArduPilot. */
export function parseAnalogFont(bytes: Uint8Array): GlyphSet {
  const data = readMcm(new TextDecoder().decode(bytes)) ?? bytes

  if (data.length === 0 || data.length % PAGE_BYTES !== 0) {
    throw new FontError('This is not a font for an analog OSD. Expected an MCM or BIN file.')
  }

  const glyphs = Array.from({ length: data.length / GLYPH_BYTES }, (_, i) =>
    readGlyph(data.subarray(i * GLYPH_BYTES, (i + 1) * GLYPH_BYTES)),
  )

  return { tile: ANALOG_TILE, glyphs }
}

const loading = new Map<string, Promise<GlyphSet>>()

/** Loads a font of the app. */
export function loadAnalogFont(url: string) {
  const known = loading.get(url)

  if (known) {
    return known
  }

  const font = fetch(url)
    .then((response) => response.arrayBuffer())
    .then((data) => parseAnalogFont(new Uint8Array(data)))

  loading.set(url, font)
  font.catch(() => loading.delete(url))

  return font
}
