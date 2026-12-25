import { GLYPHS_PER_PAGE, pageCount, type OsdFont, type TileSize } from '../font/types'
import type { Steps } from '../steps'
import { hasColorPages, type Firmware } from '../symbols'

import { applyChanges } from './history'
import type { IconPack } from './iconPacks'
import { renderTiles } from './render'
import { drawArtwork, symbolArt } from './template'
import { PAGE_COLORS, renderText, textGlyphs, type TextStyle } from './text'
import { newWords, renderTextIcons, wordTint } from './textIcons'

export const NEW_FONT_PAGES: Record<Firmware, number> = { betaflight: 4, inav: 2, ardupilot: 1 }

/**
 * Builds a font from the bundled drawings, with the default marks and without any words.
 * The colors of the style are for the extra pages.
 */
export function* createPictures(
  firmware: Firmware,
  tile: TileSize,
  style: TextStyle,
  icons: IconPack,
  iconColor: string,
): Steps<OsdFont> {
  const count = NEW_FONT_PAGES[firmware] * GLYPHS_PER_PAGE
  const blank = new Uint8ClampedArray(tile.width * tile.height * 4)
  const font: OsdFont = { format: 'new', tile, glyphs: Array(count).fill(blank) }
  const text = textGlyphs(firmware, font, { everyPage: true })
  const characters = new Set(text.map(({ index }) => index))

  const indexes = font.glyphs.flatMap((_, index) => {
    const art = characters.has(index) ? null : symbolArt(firmware, index)

    return art && !art.textColumns ? [index] : []
  })

  const drawings = yield* renderTiles(tile, indexes.length, style.effect, (context, position) => {
    const index = indexes[position]
    const page = firmware === 'inav' ? 0 : Math.floor(index / GLYPHS_PER_PAGE)
    const art = symbolArt(firmware, index)!
    const tint = icons.accents && !art.captions && wordTint(firmware, index)
    const markColor = art.isIcon ? iconColor : PAGE_COLORS[0]
    const plainColor = page === 0 ? markColor : style.colors[page]
    const color = tint ? `rgb(${tint.join(' ')})` : plainColor

    context.fillStyle = color
    context.strokeStyle = color
    drawArtwork(art, { context, text: style, color, icons, isColorful: page === 0 })
  })

  return applyChanges(font, new Map(indexes.map((index, position) => [index, drawings[position]])))
}

/** Writes all the characters and the words in icons to a font made of pictures. */
export function* writeWords(
  font: OsdFont,
  firmware: Firmware,
  style: TextStyle,
  isColorful: boolean,
): Steps<OsdFont> {
  const count = font.glyphs.length

  const textStyle = hasColorPages(firmware, pageCount(font))
    ? style
    : { ...style, colors: [style.colors[0]] }

  const words = newWords(firmware, count, isColorful)

  return applyChanges(
    font,
    new Map([
      ...(yield* renderText(font, textGlyphs(firmware, font, { everyPage: true }), textStyle)),
      ...(yield* renderTextIcons(font, firmware, words, textStyle)),
    ]),
  )
}
