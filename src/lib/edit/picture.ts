import { GLYPHS_PER_PAGE, pageCount, FontError, type OsdFont, type TileSize } from '../font/types'
import { finishSteps } from '../steps'
import { symbolByName, type Firmware, type GlyphSet } from '../symbols'

import { pageColors } from './design'
import type { GlyphChanges } from './history'
import type { LibraryIcon } from './iconLibrary'
import { renderTiles, tint, UNIT_HEIGHT, UNIT_WIDTH, type Effect } from './render'

export interface ImageSource {
  kind: 'image'
  name: string
  image: HTMLImageElement
  file: File
}

export type PictureSource = ImageSource | ({ kind: 'icon' } & LibraryIcon)

export interface PictureArea {
  first: number
  columns: number
  rows: number
}

export interface PictureStyle {
  scale: number
  offsetX: number
  offsetY: number
  /** Null keeps the colors of the image. */
  color: string | null
  /** Whether icons may have colors of their own. */
  isColorful?: boolean
  effect: Effect
}

const PICTURES: Record<Firmware, Record<string, [columns: number, rows: number]>> = {
  betaflight: { SYM_LOGO_START: [24, 4], SYM_SAT_L: [2, 1], SYM_AH_CENTER_LINE: [3, 1] },
  inav: {
    SYM_LOGO_START: [10, 4],
    SYM_PILOT_LOGO_LRG_START: [10, 4],
    SYM_PILOT_LOGO_SML_L: [3, 1],
    SYM_SAT_L: [2, 1],
    SYM_HDP_L: [2, 1],
    SYM_AUTO_THR0: [2, 1],
    SYM_AH_CH_TYPE3: [3, 1],
    SYM_AH_CH_TYPE4: [3, 1],
    SYM_AH_CH_TYPE5: [3, 1],
    SYM_AH_CH_TYPE6: [3, 1],
    SYM_AH_CH_TYPE7: [3, 1],
    SYM_AH_CH_TYPE8: [3, 1],
    SYM_AH_CH_AIRCRAFT0: [5, 1],
  },
  ardupilot: { SYM_SAT_L: [2, 1], SYM_HDOP_L: [2, 1] },
}

/** Finds the whole picture a glyph belongs to, such as a logo made of 96 glyphs. */
export function pictureArea(firmware: Firmware, index: number): PictureArea {
  const code = firmware === 'inav' ? index : index % GLYPHS_PER_PAGE

  for (const [name, [columns, rows]] of Object.entries(PICTURES[firmware])) {
    const offset = code - symbolByName(firmware, name)

    if (offset >= 0 && offset < columns * rows) {
      return { first: index - offset, columns, rows }
    }
  }

  return { first: index, columns: 1, rows: 1 }
}

/** Lists the places for logos on the first page. INAV has a large and a small one for the pilot. */
export const logoAreas = (firmware: Firmware): PictureArea[] =>
  Object.entries(PICTURES[firmware])
    .filter(([name]) => name.includes('LOGO'))
    .map(([name, [columns, rows]]) => ({ first: symbolByName(firmware, name), columns, rows }))

export async function loadImage(file: File): Promise<ImageSource> {
  const image = new Image()
  const url = URL.createObjectURL(file)

  image.src = url

  try {
    await image.decode()
  } catch {
    throw new FontError('This file is not an image. Use PNG, SVG, JPEG or WebP.')
  } finally {
    URL.revokeObjectURL(url)
  }

  if (!image.naturalWidth || !image.naturalHeight) {
    throw new FontError('This SVG has no size. Add width and height to it.')
  }

  return { kind: 'image', name: file.name, image, file }
}

export function renderPicture(
  tile: TileSize,
  source: PictureSource,
  { columns, rows }: Pick<PictureArea, 'columns' | 'rows'>,
  style: PictureStyle,
): Uint8ClampedArray[] {
  const width = columns * UNIT_WIDTH
  const height = rows * UNIT_HEIGHT
  const sourceWidth = source.kind === 'icon' ? source.width : source.image.naturalWidth
  const sourceHeight = source.kind === 'icon' ? source.height : source.image.naturalHeight
  const scale = Math.min(width / sourceWidth, height / sourceHeight) * style.scale

  const steps = renderTiles(
    tile,
    1,
    style.effect,
    (context) => {
      context.translate(width / 2 + style.offsetX, height / 2 + style.offsetY)
      context.scale(scale, scale)
      context.translate(-sourceWidth / 2, -sourceHeight / 2)

      if (source.kind === 'icon') {
        context.fillStyle = style.color ?? '#ffffff'
        context.strokeStyle = context.fillStyle
        source.draw(context, style.isColorful ?? true)

        return
      }

      context.imageSmoothingQuality = 'high'

      const image = style.color
        ? tint(source.image, sourceWidth, sourceHeight, style.color)
        : source.image

      context.drawImage(image, 0, 0, sourceWidth, sourceHeight)
    },
    { columns, rows },
  )

  return finishSteps(steps)
}

/** Replaces a whole set, such as all direction arrows, with the states of one icon. */
export function placeSet(
  font: OsdFont,
  iconAt: (value: number) => LibraryIcon,
  { glyphs }: GlyphSet,
  style: PictureStyle,
  onAllPages: boolean,
): GlyphChanges {
  return new Map(
    glyphs.flatMap(({ index, value }) => {
      const area = { first: index, columns: 1, rows: 1 }

      return [...placePicture(font, { kind: 'icon', ...iconAt(value) }, area, style, onAllPages)]
    }),
  )
}

/** Places a picture into the font, optionally on every color page in the color of that page. */
export function placePicture(
  font: OsdFont,
  source: PictureSource,
  area: PictureArea,
  style: PictureStyle,
  onAllPages: boolean,
): GlyphChanges {
  const changes: GlyphChanges = new Map()
  const ownPage = Math.floor(area.first / GLYPHS_PER_PAGE)
  const pages = onAllPages ? Array.from({ length: pageCount(font) }, (_, page) => page) : [ownPage]

  for (const page of pages) {
    const color = style.color && page !== ownPage ? pageColors(font)[page] : style.color
    const isColorful = page === 0 || pages.length === 1

    renderPicture(font.tile, source, area, { ...style, color, isColorful }).forEach(
      (pixels, offset) => {
        const index = area.first + (page - ownPage) * GLYPHS_PER_PAGE + offset

        if (index < font.glyphs.length) {
          changes.set(index, pixels)
        }
      },
    )
  }

  return changes
}
