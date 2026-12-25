import { GLYPHS_PER_PAGE, type OsdFont, type TileSize } from '../font/types'
import { hasColorPages, type Firmware } from '../symbols'
import type { Steps } from '../steps'
import { applyChanges } from './history'
import type { IconPack } from './icon-packs'
import { renderTiles } from './render'
import { drawArtwork, symbolArt } from './template'
import { PAGE_COLORS, renderText, textGlyphs, type TextStyle } from './text'
import { newCaptions, renderTextIcons, wordTint } from './text-icons'

const PAGES: Record<Firmware, number> = { betaflight: 4, inav: 2, ardupilot: 1 }

/** Builds a complete font from a typeface and the bundled drawings, with the default marks. */
export function* createFont(
  firmware: Firmware,
  tile: TileSize,
  style: TextStyle,
  icons: IconPack,
  iconColor: string,
): Steps<OsdFont> {
  const count = PAGES[firmware] * GLYPHS_PER_PAGE
  const blank = new Uint8ClampedArray(tile.width * tile.height * 4)
  const font: OsdFont = { format: 'new', tile, glyphs: Array(count).fill(blank) }
  const text = textGlyphs(firmware, font, { everyPage: true })
  const characters = new Set(text.map(({ index }) => index))
  const indexes = font.glyphs.flatMap((_, index) =>
    !characters.has(index) && symbolArt(firmware, index) ? [index] : [],
  )

  const drawings = yield* renderTiles(tile, indexes.length, style.effect, (context, position) => {
    const index = indexes[position]
    const page = firmware === 'inav' ? 0 : Math.floor(index / GLYPHS_PER_PAGE)
    const art = symbolArt(firmware, index)!
    const tint = icons.accents && !art.captions && wordTint(firmware, index)
    const plainColor = page === 0 && art.isIcon ? iconColor : PAGE_COLORS[page]
    const color = tint ? `rgb(${tint.join(' ')})` : plainColor
    context.fillStyle = color
    context.strokeStyle = color
    drawArtwork(art, { context, text: style, color, icons, isColorful: page === 0 })
  })
  const pictures = applyChanges(
    font,
    new Map(indexes.map((index, position) => [index, drawings[position]])),
  )
  const textStyle = hasColorPages(firmware, PAGES[firmware])
    ? style
    : { ...style, colors: [style.colors[0]] }
  const captions = newCaptions(firmware, count, Boolean(icons.accents))
  return applyChanges(
    pictures,
    new Map([
      ...(yield* renderText(pictures, text, textStyle)),
      ...(yield* renderTextIcons(pictures, firmware, captions, textStyle)),
    ]),
  )
}
