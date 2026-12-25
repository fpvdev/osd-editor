import { decodeBmp } from './bmp'
import { decodePng } from './png'
import {
  FontError,
  GLYPHS_PER_PAGE,
  MAX_PAGES,
  TILE_SIZES,
  type OsdFont,
  type RgbaImage,
  type TileSize,
} from './types'

const HDZERO_COLUMNS = 16
const HDZERO_ROWS = 32
const HDZERO_GAPS = [0, 6]
const HDZERO_TRANSPARENT = 127

function cropTile(image: RgbaImage, left: number, top: number, tile: TileSize) {
  const pixels = new Uint8ClampedArray(tile.width * tile.height * 4)

  for (let y = 0; y < tile.height; y++) {
    const start = ((top + y) * image.width + left) * 4

    pixels.set(image.data.subarray(start, start + tile.width * 4), y * tile.width * 4)
  }

  return pixels
}

type ImageSize = Pick<RgbaImage, 'width' | 'height'>

/** Each page is a column of 256 tiles. Pages sit side by side, or stacked in older INAV fonts. */
function avatarLayout(image: ImageSize) {
  for (const tile of TILE_SIZES) {
    const columns = image.width / tile.width
    const stacked = image.height / (tile.height * GLYPHS_PER_PAGE)

    if (!Number.isInteger(columns) || !Number.isInteger(stacked)) {
      continue
    }

    if (columns * stacked > MAX_PAGES || (columns > 1 && stacked > 1)) {
      continue
    }

    return { tile, columns, stacked }
  }

  return null
}

function parseAvatar(image: RgbaImage): OsdFont | null {
  const layout = avatarLayout(image)

  if (!layout) {
    return null
  }

  const { tile, columns, stacked } = layout

  const glyphs = Array.from({ length: columns * stacked * GLYPHS_PER_PAGE }, (_, index) => {
    const page = Math.floor(index / GLYPHS_PER_PAGE)
    const row = stacked > 1 ? index : index % GLYPHS_PER_PAGE
    const column = stacked > 1 ? 0 : page

    return cropTile(image, column * tile.width, row * tile.height, tile)
  })

  return { format: 'avatar', tile, glyphs }
}

/** A 16x32 grid holding two pages, with rgb(127, 127, 127) standing in for transparency. */
function hdzeroLayout(image: ImageSize) {
  for (const tile of TILE_SIZES) {
    for (const gap of HDZERO_GAPS) {
      if (image.width !== HDZERO_COLUMNS * (tile.width + gap) + gap) {
        continue
      }

      if (image.height !== HDZERO_ROWS * (tile.height + gap) + gap) {
        continue
      }

      return { tile, gap }
    }
  }

  return null
}

function parseHdzero(image: RgbaImage): OsdFont | null {
  const layout = hdzeroLayout(image)

  if (!layout) {
    return null
  }

  const { tile, gap } = layout

  const glyphs = Array.from({ length: HDZERO_COLUMNS * HDZERO_ROWS }, (_, index) => {
    const column = index % HDZERO_COLUMNS
    const row = Math.floor(index / HDZERO_COLUMNS)
    const left = gap + column * (tile.width + gap)
    const top = gap + row * (tile.height + gap)
    const pixels = cropTile(image, left, top, tile)

    for (let i = 0; i < pixels.length; i += 4) {
      const isKey =
        pixels[i] === HDZERO_TRANSPARENT &&
        pixels[i + 1] === HDZERO_TRANSPARENT &&
        pixels[i + 2] === HDZERO_TRANSPARENT

      if (isKey) {
        pixels.fill(0, i, i + 4)
      }
    }

    return pixels
  })

  return { format: 'hdzero', tile, glyphs }
}

const binTile = (bytes: Uint8Array) =>
  TILE_SIZES.find(({ width, height }) => bytes.length === width * height * 4 * GLYPHS_PER_PAGE)

/** Raw RGBA tiles of a single page. */
function parseBin(bytes: Uint8Array): OsdFont | null {
  const tile = binTile(bytes)

  if (!tile) {
    return null
  }

  const size = tile.width * tile.height * 4

  const glyphs = Array.from({ length: GLYPHS_PER_PAGE }, (_, index) =>
    Uint8ClampedArray.from(bytes.subarray(index * size, (index + 1) * size)),
  )

  return { format: 'wtfos-bin', tile, glyphs }
}

const startsWith = (bytes: Uint8Array, signature: number[]) =>
  signature.every((byte, index) => bytes[index] === byte)

const isPng = (bytes: Uint8Array) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47])
const isBmp = (bytes: Uint8Array) => startsWith(bytes, [0x42, 0x4d])

function decodeImage(bytes: Uint8Array): RgbaImage | null {
  if (isPng(bytes)) {
    return decodePng(bytes)
  }

  if (isBmp(bytes)) {
    return decodeBmp(bytes)
  }

  return null
}

function imageSize(bytes: Uint8Array): ImageSize | null {
  if (bytes.length < 26) {
    return null
  }

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

  if (isPng(bytes)) {
    return { width: view.getUint32(16), height: view.getUint32(20) }
  }

  if (isBmp(bytes)) {
    return { width: view.getInt32(18, true), height: Math.abs(view.getInt32(22, true)) }
  }

  return null
}

/** Tells the glyph size without decoding the image. Files that are not fonts have none. */
export function fontTile(bytes: Uint8Array): TileSize | null {
  const bin = binTile(bytes)

  if (bin) {
    return bin
  }

  const size = imageSize(bytes)

  return size && ((avatarLayout(size) ?? hdzeroLayout(size))?.tile ?? null)
}

export function parseFont(bytes: Uint8Array): OsdFont {
  const bin = parseBin(bytes)

  if (bin) {
    return bin
  }

  const image = decodeImage(bytes)

  if (!image) {
    throw new FontError('Unknown file type. Expected a PNG, BMP, BIN or ZIP font.')
  }

  const font = parseAvatar(image) ?? parseHdzero(image)

  if (!font) {
    throw new FontError(
      `A ${image.width}×${image.height} image does not match any known OSD font layout.`,
    )
  }

  return font
}

/** Joins page files such as font_hd.bin and font_hd_2.bin into one font. */
export function joinPages(fonts: OsdFont[]): OsdFont {
  const [first, ...rest] = fonts

  if (rest.length === 0) {
    return first
  }

  if (fonts.some((font) => font.format !== 'wtfos-bin')) {
    throw new FontError('Only .bin page files can be opened together.')
  }

  if (rest.some((font) => font.tile !== first.tile)) {
    throw new FontError('These files have different glyph sizes.')
  }

  if (fonts.length > MAX_PAGES) {
    throw new FontError(`A font can have at most ${MAX_PAGES} pages.`)
  }

  return { ...first, glyphs: fonts.flatMap((font) => font.glyphs) }
}
