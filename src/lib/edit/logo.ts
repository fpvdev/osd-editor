import { GLYPHS_PER_PAGE, pageCount, type OsdFont } from '../font/types'
import type { Steps } from '../steps'
import { hasColorPages, type Firmware } from '../symbols'

import type { GlyphChanges } from './history'
import { logoAreas, renderPicture, type ImageSource, type PictureArea } from './picture'
import { renderTiles, UNIT_HEIGHT, UNIT_WIDTH } from './render'
import type { TextStyle } from './text'
import { FALLBACK_TYPEFACE } from './typefaces'

/** Text, or an image that keeps its own colors. */
export type Logo = string | ImageSource

export const isEmptyLogo = (logo: Logo) => typeof logo === 'string' && logo.trim() === ''

const MARGIN = 3
const MEASURED_SIZE = 100
const LINE_GAP = 20

/** Draws text as large as the area allows and centers it by its visible shape. */
function drawText(
  context: CanvasRenderingContext2D,
  text: string,
  family: string,
  { columns, rows }: PictureArea,
) {
  if (!text) {
    return
  }

  const width = columns * UNIT_WIDTH
  const height = rows * UNIT_HEIGHT
  const allLines = text.split('\n').map((line) => line.trim())
  // Only one line can be read in a logo that is one glyph high.
  const lines = rows > 1 ? allLines : allLines.slice(0, 1)

  context.font = `${MEASURED_SIZE}px "${family}", "${FALLBACK_TYPEFACE.family}"`
  context.textAlign = 'left'
  const boxes = lines.map((line) => context.measureText(line))
  const ascent = Math.max(...boxes.map((box) => box.actualBoundingBoxAscent))
  const descent = Math.max(...boxes.map((box) => box.actualBoundingBoxDescent))

  const textWidth = Math.max(
    ...boxes.map((box) => box.actualBoundingBoxLeft + box.actualBoundingBoxRight),
  )

  const lineHeight = ascent + descent + LINE_GAP
  const textHeight = lineHeight * lines.length - LINE_GAP
  const maxHeight = height * (lines.length > 1 ? 0.92 : 0.6)
  const scale = Math.min((width - 2 * MARGIN) / textWidth, maxHeight / textHeight)

  context.translate(width / 2, height / 2)
  context.scale(scale, scale)

  lines.forEach((line, i) => {
    const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right } = boxes[i]

    context.fillText(line, (left - right) / 2, ascent - textHeight / 2 + i * lineHeight)
  })
}

/** Puts one logo into every place that the firmware has for logos. Empty text clears them. */
export function* redrawLogo(
  font: OsdFont,
  firmware: Firmware,
  logo: Logo,
  style: TextStyle,
): Steps<GlyphChanges> {
  const changes: GlyphChanges = new Map()
  const { tile } = font
  const pages = hasColorPages(firmware, pageCount(font)) ? pageCount(font) : 1

  for (const area of logoAreas(firmware)) {
    const size = area.columns * area.rows

    const image =
      typeof logo === 'string'
        ? null
        : renderPicture(tile, logo, area, {
            scale: 1,
            offsetX: 0,
            offsetY: 0,
            color: null,
            effect: { ...style.effect, size: 0 },
          })

    const drawings = yield* renderTiles(
      tile,
      typeof logo === 'string' ? pages : 0,
      style.effect,
      (context, page) => {
        context.fillStyle = style.colors[page] ?? style.colors[0]
        drawText(context, String(logo).trim(), style.family, area)
      },
      area,
    )

    for (let position = 0; position < pages * size; position++) {
      const offset = position % size
      const page = Math.floor(position / size)
      const index = area.first + page * GLYPHS_PER_PAGE + offset

      if (index < font.glyphs.length) {
        changes.set(index, image?.[offset] ?? drawings[position])
      }
    }
  }

  return changes
}
