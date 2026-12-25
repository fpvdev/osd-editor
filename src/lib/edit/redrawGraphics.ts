import { GLYPHS_PER_PAGE, type OsdFont, type TileSize } from '../font/types'
import type { Steps } from '../steps'
import { symbolCode, type Firmware } from '../symbols'

import { COMPASS_LETTER_HEIGHT, compassDrawing } from './compasses'
import { applyChanges, type GlyphChanges } from './history'
import type { IconPack } from './iconPacks'
import { renderTiles, UNIT_WIDTH } from './render'
import { CAPTIONED_ICON, drawArtwork, NORTH_COLOR, symbolArt, type MarkStyles } from './template'
import { isBlank, textGlyph, type TextStyle } from './text'
import {
  captionWords,
  findTextIcons,
  joinCaption,
  newCaptions,
  renderTextIcons,
  recolorWords,
  toColor,
  wordTint,
  type TextIcon,
} from './textIcons'

const GAP = 2.5

/** Moves the icon up and shrinks it when the words in the glyph start higher than usual. */
function fitAbove(context: CanvasRenderingContext2D, top: number) {
  const size = Math.min(CAPTIONED_ICON.size, top - GAP - 1)
  const scale = size / CAPTIONED_ICON.size

  context.translate(UNIT_WIDTH / 2, top - GAP - size / 2)
  context.scale(scale, scale)
  context.translate(-UNIT_WIDTH / 2, -CAPTIONED_ICON.y)
}

/** Replaces the pictures that the icon pack has. Words are kept, but colorful packs color them. */
export function* redrawIcons(
  font: OsdFont,
  firmware: Firmware,
  icons: IconPack,
  style: TextStyle,
): Steps<GlyphChanges> {
  const { tile, glyphs } = font
  const found = new Map(findTextIcons(firmware, font).map((icon) => [icon.index, icon]))

  yield

  const added = new Map(
    newCaptions(firmware, glyphs.length, Boolean(icons.accents)).map((icon) => [icon.index, icon]),
  )

  const indexes = glyphs.flatMap((glyph, index) => {
    const isPicture = symbolArt(firmware, index)?.isIcon && !textGlyph(firmware, index)

    return isPicture && !isBlank(glyph) ? [index] : []
  })

  const captionOf = (index: number) => (found.get(index) ?? added.get(index))?.caption

  const pictures = yield* renderTiles(tile, indexes.length, style.effect, (context, position) => {
    const index = indexes[position]
    const page = Math.floor(index / GLYPHS_PER_PAGE)
    const color = style.colors[page] ?? style.colors[0]

    context.fillStyle = color
    context.strokeStyle = color
    const caption = captionOf(index)

    if (caption) {
      fitAbove(context, caption.top)
    }

    const isColorful = page === 0 || style.colors.length === 1

    drawArtwork(symbolArt(firmware, index)!, { context, text: style, color, icons, isColorful })
  })

  yield
  const changes: GlyphChanges = new Map()

  const tintOf = ({ index, color }: TextIcon) =>
    icons.accents && !color ? wordTint(firmware, index) : null

  for (const icon of found.values()) {
    const tint = tintOf(icon)

    if (tint && !icon.caption) {
      changes.set(icon.index, recolorWords(glyphs[icon.index], tint))
    }
  }

  const withoutWords: TextIcon[] = []

  indexes.forEach((index, position) => {
    const icon = found.get(index)
    const words = icon && captionWords(glyphs[index], tile, icon)
    const tint = icon && tintOf(icon)
    const picture = pictures[position]

    if (!words) {
      changes.set(index, picture)
    } else if (tint) {
      const recolored = recolorWords(words, tint)

      changes.set(index, joinCaption({ ...icon, color: tint }, picture, recolored))
    } else {
      changes.set(index, joinCaption(icon, picture, words))
    }

    const missing = added.get(index)

    if (!words && missing) {
      withoutWords.push(missing)
    }
  })

  const redrawn = applyChanges(font, changes)

  return new Map([...changes, ...(yield* renderTextIcons(redrawn, firmware, withoutWords, style))])
}

function moveRows(pixels: Uint8ClampedArray, tile: TileSize, rows: number) {
  const offset = rows * tile.width * 4
  const result = new Uint8ClampedArray(pixels.length)

  if (offset >= 0) {
    result.set(pixels.subarray(0, pixels.length - offset), offset)
  } else {
    result.set(pixels.subarray(-offset))
  }

  return result
}

export interface MarkSet {
  part: keyof MarkStyles
  indexes: number[]
}

/** Finds the crosshair, horizon or compass that a glyph belongs to, on the same color page. */
export function markSet(font: OsdFont, firmware: Firmware, index: number): MarkSet | null {
  const part = symbolArt(firmware, index)?.part

  if (!part) {
    return null
  }

  const first = index - symbolCode(firmware, index)

  const found = font.glyphs.flatMap((_, other) => {
    const isOnPage = other - symbolCode(firmware, other) === first
    const art = isOnPage ? symbolArt(firmware, other) : null

    return art?.part === part ? [{ index: other, column: art.column }] : []
  })

  return { part, indexes: found.sort((a, b) => a.column - b.column).map((glyph) => glyph.index) }
}

interface MarkOptions {
  redrawsLetters?: boolean
  /** Limits the change to some of the glyphs. */
  includes?: (index: number) => boolean
}

/** Replaces the marks that have a style. By default letters of the compass are only moved. */
export function* redrawMarks(
  font: OsdFont,
  firmware: Firmware,
  marks: MarkStyles,
  style: TextStyle,
  { redrawsLetters = false, includes }: MarkOptions = {},
): Steps<GlyphChanges> {
  const { tile, glyphs } = font

  const indexes = glyphs.flatMap((_, index) => {
    const part = symbolArt(firmware, index)?.part

    return part && marks[part] && (includes?.(index) ?? true) ? [index] : []
  })

  const letters = new Map(
    (marks.compass && !redrawsLetters ? findTextIcons(firmware, font) : [])
      .filter(({ index }) => symbolArt(firmware, index)?.letter)
      .map((icon) => [icon.index, icon]),
  )

  yield

  const colorOf = (index: number) => {
    const page = Math.floor(index / GLYPHS_PER_PAGE)
    const isColorful = page === 0 || style.colors.length === 1

    return { color: style.colors[page] ?? style.colors[0], isColorful }
  }

  const pictures = yield* renderTiles(tile, indexes.length, style.effect, (context, position) => {
    const index = indexes[position]
    const { color, isColorful } = colorOf(index)

    context.fillStyle = color
    context.strokeStyle = color
    const isWithoutLetters = letters.has(index)
    const pen = { context, text: style, color, ...marks, isColorful, isWithoutLetters }

    drawArtwork(symbolArt(firmware, index)!, pen)
  })

  return new Map(
    indexes.map((index, position) => {
      const icon = letters.get(index)
      const words = icon && captionWords(glyphs[index], tile, icon)

      if (!icon?.caption || !words || !marks.compass) {
        return [index, pictures[position]]
      }

      const scale = tile.width / UNIT_WIDTH
      const { top, baseline } = icon.caption
      const center = compassDrawing(marks.compass).baseline - COMPASS_LETTER_HEIGHT / 2
      const rows = Math.round((center - (top + baseline) / 2) * scale)
      const { color: plainColor, isColorful } = colorOf(index)
      const isNorth = symbolArt(firmware, index)?.letter === 'N'
      const color = toColor(isNorth && isColorful ? NORTH_COLOR : plainColor)
      const letter = moveRows(recolorWords(words, color), tile, rows)

      const caption = {
        ...icon.caption,
        top: top + rows / scale,
        baseline: baseline + rows / scale,
      }

      return [index, joinCaption({ index, color, caption }, pictures[position], letter)]
    }),
  )
}
