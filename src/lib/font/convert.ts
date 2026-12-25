import { FHD_TILE, GLYPHS_PER_PAGE, HD_TILE, type OsdFont, type TileSize } from './types'

const HDZERO_GLYPHS = 2 * GLYPHS_PER_PAGE
const HDZERO_TRANSPARENT = 127
const OPAQUE_FROM = 128

/** Weights of the source pixels that each target pixel covers. */
function coverage(from: number, to: number) {
  const ratio = from / to

  return Array.from({ length: to }, (_, target) => {
    const start = target * ratio
    const end = start + ratio
    const weights: [source: number, weight: number][] = []

    for (let source = Math.floor(start); source < Math.min(from, Math.ceil(end)); source++) {
      const weight = (Math.min(end, source + 1) - Math.max(start, source)) / ratio

      if (weight > 1e-6) {
        weights.push([source, weight])
      }
    }

    return weights
  })
}

export function resizeGlyph(pixels: Uint8ClampedArray, from: TileSize, to: TileSize) {
  const columns = coverage(from.width, to.width)
  const rows = coverage(from.height, to.height)
  const result = new Uint8ClampedArray(to.width * to.height * 4)

  rows.forEach((rowWeights, y) => {
    columns.forEach((columnWeights, x) => {
      const sum = [0, 0, 0, 0]

      for (const [sourceY, weightY] of rowWeights) {
        for (const [sourceX, weightX] of columnWeights) {
          const source = (sourceY * from.width + sourceX) * 4
          const alpha = pixels[source + 3] * weightY * weightX

          sum[0] += pixels[source] * alpha
          sum[1] += pixels[source + 1] * alpha
          sum[2] += pixels[source + 2] * alpha
          sum[3] += alpha
        }
      }

      if (sum[3] === 0) {
        return
      }

      result.set(
        [sum[0] / sum[3], sum[1] / sum[3], sum[2] / sum[3], sum[3]],
        (y * to.width + x) * 4,
      )
    })
  })

  return result
}

export const isSameTile = (a: TileSize, b: TileSize) => a.width === b.width && a.height === b.height

export function resizeFont(font: OsdFont, tile: TileSize): OsdFont {
  if (isSameTile(font.tile, tile)) {
    return font
  }

  return { ...font, tile, glyphs: font.glyphs.map((glyph) => resizeGlyph(glyph, font.tile, tile)) }
}

/** HDZero shows two pages and has no translucency, so every pixel becomes opaque or empty. */
export function toHdzero(font: OsdFont): OsdFont {
  const size = font.tile.width * font.tile.height * 4

  const glyphs = Array.from({ length: HDZERO_GLYPHS }, (_, index) => {
    const source = font.glyphs[index]
    const pixels = new Uint8ClampedArray(size)

    if (!source) {
      return pixels
    }

    for (let i = 0; i < size; i += 4) {
      const alpha = source[i + 3]

      if (alpha < OPAQUE_FROM) {
        continue
      }

      const color = [0, 1, 2].map((channel) => Math.round((source[i + channel] * alpha) / 255))
      const isKey = color.every((value) => value === HDZERO_TRANSPARENT)

      pixels.set(isKey ? [126, 126, 126, 255] : [...color, 255], i)
    }

    return pixels
  })

  return { format: 'hdzero', tile: font.tile, glyphs }
}

export const OUTPUT_TILES = [HD_TILE, FHD_TILE]
