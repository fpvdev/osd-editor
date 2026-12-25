import { encode } from 'fast-png'

import { toHdzero } from './convert'
import { GLYPHS_PER_PAGE, pageCount, type OsdFont, type RgbaImage, type TileSize } from './types'

const HDZERO_COLUMNS = 16
const HDZERO_ROWS = 32
const HDZERO_TRANSPARENT = 127
const BMP_HEADER_SIZE = 54

function pasteTile(
  image: RgbaImage,
  left: number,
  top: number,
  tile: TileSize,
  pixels: Uint8ClampedArray,
) {
  const rowSize = tile.width * 4

  for (let y = 0; y < tile.height; y++) {
    const row = pixels.subarray(y * rowSize, (y + 1) * rowSize)

    image.data.set(row, ((top + y) * image.width + left) * 4)
  }
}

const createImage = (width: number, height: number): RgbaImage => ({
  width,
  height,
  data: new Uint8ClampedArray(width * height * 4),
})

const encodeRgba = ({ width, height, data }: RgbaImage) =>
  encode({ width, height, data: new Uint8Array(data.buffer), channels: 4, depth: 8 })

export function encodeGlyph(pixels: Uint8ClampedArray, tile: TileSize): Uint8Array {
  return encodeRgba({ ...tile, data: new Uint8ClampedArray(pixels) })
}

/** A Walksnail and wtfos PNG with 256 rows and the pages side by side. */
export function encodeAvatar(font: OsdFont): Uint8Array {
  const { tile, glyphs } = font
  const image = createImage(pageCount(font) * tile.width, GLYPHS_PER_PAGE * tile.height)

  glyphs.forEach((pixels, index) => {
    const page = Math.floor(index / GLYPHS_PER_PAGE)

    pasteTile(image, page * tile.width, (index % GLYPHS_PER_PAGE) * tile.height, tile, pixels)
  })

  return encodeRgba(image)
}

/** Raw RGBA tiles of one page, as msp-osd read them before 0.12. */
export function encodeBin({ tile, glyphs }: OsdFont, page: number): Uint8Array {
  const size = tile.width * tile.height * 4
  const bytes = new Uint8Array(GLYPHS_PER_PAGE * size)
  const first = page * GLYPHS_PER_PAGE

  glyphs
    .slice(first, first + GLYPHS_PER_PAGE)
    .forEach((pixels, index) => bytes.set(pixels, index * size))

  return bytes
}

/** The goggles read a 24-bit bottom-up BMP and expect the pixels right after the 54 byte header. */
function encodeBmp({ width, height, data }: RgbaImage): Uint8Array {
  const stride = Math.ceil((width * 3) / 4) * 4
  const bytes = new Uint8Array(BMP_HEADER_SIZE + stride * height)
  const view = new DataView(bytes.buffer)

  bytes.set([0x42, 0x4d])
  view.setUint32(2, bytes.length, true)
  view.setUint32(10, BMP_HEADER_SIZE, true)
  view.setUint32(14, 40, true)
  view.setInt32(18, width, true)
  view.setInt32(22, height, true)
  view.setUint16(26, 1, true)
  view.setUint16(28, 24, true)
  view.setUint32(34, stride * height, true)

  for (let y = 0; y < height; y++) {
    const row = BMP_HEADER_SIZE + (height - 1 - y) * stride

    for (let x = 0; x < width; x++) {
      const source = (y * width + x) * 4
      const isOpaque = data[source + 3] > 0

      for (let channel = 0; channel < 3; channel++) {
        bytes[row + x * 3 + channel] = isOpaque ? data[source + 2 - channel] : HDZERO_TRANSPARENT
      }
    }
  }

  return bytes
}

export function encodeHdzero(font: OsdFont): Uint8Array {
  const { tile, glyphs } = toHdzero(font)
  const image = createImage(HDZERO_COLUMNS * tile.width, HDZERO_ROWS * tile.height)

  glyphs.forEach((pixels, index) => {
    const left = (index % HDZERO_COLUMNS) * tile.width
    const top = Math.floor(index / HDZERO_COLUMNS) * tile.height

    pasteTile(image, left, top, tile, pixels)
  })

  return encodeBmp(image)
}
