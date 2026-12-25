import { GLYPHS_PER_PAGE, type OsdFont, type TileSize } from '../font/types'
import type { Steps } from '../steps'
import type { Firmware } from '../symbols'

import type { GlyphChanges } from './history'
import { renderTiles, UNIT_WIDTH } from './render'
import { CAPTION_PLACE, drawArtwork, symbolArt, type Color } from './template'
import { drawLabel, textGlyph, type TextStyle } from './text'

/** Where the words next to a picture are, in units. */
export interface Caption {
  text: string
  x: number
  top: number
  /** Where the picture goes on. Missing when nothing is below the words. */
  end?: number
  baseline: number
  capHeight: number
}

export interface TextIcon {
  index: number
  /** Null when the icon has the plain color of the text. */
  color: Color | null
  /** Missing when the whole icon is text. */
  caption?: Caption
}

interface Pixel {
  x: number
  y: number
  color: Color
}

interface DrawnIcon {
  icon: TextIcon
  /** The glyph without its words. */
  picture?: Uint8ClampedArray
  /** The words alone. */
  words?: Uint8ClampedArray
}

/** What is known about the glyphs drawn here, so that they can be redrawn without guessing. */
const drawnIcons = new WeakMap<Uint8ClampedArray, DrawnIcon>()

export const toColor = (hex: string) =>
  [1, 3, 5].map((start) => parseInt(hex.slice(start, start + 2), 16)) as Color

const BRIGHT_FROM = 110
const SAME_COLOR = 0.4
const PLAIN_CHROMA = 0.2
const SINGLE_COLOR_SHARE = 0.9
const X_HEIGHT = 0.72
const LETTER_WIDTH = 0.8
const LETTER_WIDTHS: Record<string, number> = { m: 1.15, f: 0.5, t: 0.5 }
const MAX_WIDTH_MISMATCH = Math.log(1.6)

/** Without a picture these could be another word, such as ON or FLY. */
const NEEDS_PICTURE = /^(MIN|HR|DIS)$/

/** Text is bright, so this leaves out outlines and shadows. */
function brightPixels(pixels: Uint8ClampedArray, tile: TileSize): Pixel[] {
  const result: Pixel[] = []

  for (let i = 0; i < pixels.length; i += 4) {
    const color: Color = [pixels[i], pixels[i + 1], pixels[i + 2]]

    if ((Math.max(...color) * pixels[i + 3]) / 255 < BRIGHT_FROM) {
      continue
    }

    const position = i / 4

    result.push({ x: position % tile.width, y: Math.floor(position / tile.width), color })
  }

  return result
}

/** Compares colors without their brightness, since the edges of letters fade to black. */
function isSameColor(a: Color, b: Color) {
  const [brightnessA, brightnessB] = [Math.max(...a), Math.max(...b)]

  return a.every((value, i) => Math.abs(value / brightnessA - b[i] / brightnessB) < SAME_COLOR)
}

/** Splits pixels by color, starting with the most common one. */
function groupByColor(pixels: Pixel[]): Pixel[][] {
  const groups: Pixel[][] = []
  const brightestFirst = pixels.toSorted((a, b) => Math.max(...b.color) - Math.max(...a.color))

  for (const pixel of brightestFirst) {
    const group = groups.find(([first]) => isSameColor(first.color, pixel.color))

    if (group) {
      group.push(pixel)
    } else {
      groups.push([pixel])
    }
  }

  return groups.toSorted((a, b) => b.length - a.length)
}

function textColor(pixels: Pixel[]): Color | null {
  const { color } = pixels[0]
  const brightness = Math.max(...color)

  return brightness - Math.min(...color) < brightness * PLAIN_CHROMA ? null : color
}

/** Text without a picture has one color. */
function plainText(index: number, pixels: Pixel[]): TextIcon[] {
  const [main] = groupByColor(pixels)
  const isPlain = main && main.length >= pixels.length * SINGLE_COLOR_SHARE

  return isPlain ? [{ index, color: textColor(main) }] : []
}

/** Finds the continuous ranges of a sorted or unsorted set of coordinates. */
function ranges(values: number[]): [first: number, last: number][] {
  const result: [number, number][] = []

  for (const value of [...new Set(values)].sort((a, b) => a - b)) {
    const current = result.at(-1)

    if (current && value === current[1] + 1) {
      current[1] = value
    } else {
      result.push([value, value])
    }
  }

  return result
}

const isLow = (text: string) => /^[mn]+$/.test(text)

/** Usual width of a word relative to its visible height. */
function usualProportions(text: string) {
  const width = [...text].reduce((sum, letter) => sum + (LETTER_WIDTHS[letter] ?? LETTER_WIDTH), 0)

  return isLow(text) ? width / X_HEIGHT : width
}

/** Tells letters that touch each other from shapes such as mountains, boxes and arrows. */
function areJoinedLetters(pixels: Pixel[], text: string) {
  const span = (part: Pixel[]) => {
    const columns = part.map(({ x }) => x)

    return Math.max(...columns) - Math.min(...columns) + 1
  }

  const rows = pixels.map(({ y }) => y)
  const [top, bottom] = [Math.min(...rows), Math.max(...rows)]
  const upper = pixels.filter(({ y }) => y < top + (bottom - top) / 3)
  const last = pixels.filter(({ y }) => y === bottom)
  const longestRow = Math.max(...rows.map((row) => rows.filter((y) => y === row).length))
  const width = span(pixels)
  const hasWideTop = text !== text.toUpperCase() || span(upper) > 0.6 * width
  const isWide = hasWideTop && span(last) > 0.5 * width

  return isWide && last.length < 0.9 * span(last) && (text === 'ft' || longestRow < 0.96 * width)
}

/** Looks for a line of letters at the bottom among pixels of one color. */
function findCaption(
  pixels: Pixel[],
  hasPicture: (top: number) => boolean,
  tile: TileSize,
  wordings: string[],
  isTinted: boolean,
): Caption | null {
  const scale = tile.width / UNIT_WIDTH
  const lines = ranges(pixels.map(({ y }) => y))
  const maxLinesAbove = isTinted || !textColor(pixels) ? 3 : 0
  const [top, bottom] = lines.at(-1)!
  const height = (bottom - top + 1) / scale

  if (lines.length - 1 > maxLinesAbove || bottom / scale < 22 || height < 4 || height > 12) {
    return null
  }

  const inLine = pixels.filter(({ y }) => y >= top)

  const letters = ranges(inLine.map(({ x }) => x)).map(([left, right]) => {
    const rows = inLine.filter(({ x }) => x >= left && x <= right).map(({ y }) => y)

    return { left, right, top: Math.min(...rows), bottom: Math.max(...rows) }
  })

  const width = (letters.at(-1)!.right - letters[0].left + 1) / scale
  const mismatch = (text: string) => Math.abs(Math.log(width / height / usualProportions(text)))
  const text = wordings.toSorted((a, b) => mismatch(a) - mismatch(b))[0]
  const isUpperCase = text === text.toUpperCase()

  const tolerance = Math.max(1, 1.2 * scale)

  const isAligned = letters.every(
    (letter) =>
      bottom - letter.bottom <= tolerance && (!isUpperCase || letter.top - top <= tolerance),
  )

  const isSplit = letters.length >= Math.min(2, text.length)
  const hasLetters = letters.length <= text.length && (isSplit || areJoinedLetters(inLine, text))

  if (!isAligned || !hasLetters || mismatch(text) > MAX_WIDTH_MISMATCH) {
    return null
  }

  if (NEEDS_PICTURE.test(text) && !hasPicture(top)) {
    return null
  }

  const [first] = letters
  const firstHeight = (first.bottom - first.top + 1) / scale

  return {
    text,
    x: (letters[0].left + letters.at(-1)!.right + 1) / 2 / scale,
    top: top / scale,
    baseline: (first.bottom + 1) / scale,
    capHeight: isLow(text) ? firstHeight / X_HEIGHT : firstHeight,
  }
}

/** Tells a line of letters above the caption from a solid part of the picture. */
function hasWordsAbove(pixels: Pixel[], { top, baseline }: Caption, tile: TileSize) {
  const scale = tile.width / UNIT_WIDTH
  const above = pixels.filter(({ y }) => y < top * scale)

  if (above.length === 0) {
    return false
  }

  const [first, last] = ranges(above.map(({ y }) => y)).at(-1)!
  const line = above.filter(({ y }) => y >= first)
  const columns = line.map(({ x }) => x)
  const height = last - first + 1
  const area = height * (Math.max(...columns) - Math.min(...columns) + 1)

  return Math.abs(height / scale - (baseline - top)) < 1.5 && line.length < 0.7 * area
}

/** Looks for a letter that has nothing but a tick or a ruler next to it. */
function findLetter(pixels: Pixel[], tile: TileSize, text: string): Caption | null {
  const scale = tile.width / UNIT_WIDTH

  const lines = ranges(pixels.map(({ y }) => y)).map(([top, bottom]) => {
    const columns = pixels.filter(({ y }) => y >= top && y <= bottom).map(({ x }) => x)
    const [left, right] = [Math.min(...columns), Math.max(...columns) + 1]
    const [width, height] = [right - left, bottom + 1 - top].map((size) => size / scale)

    return { top, bottom: bottom + 1, left, right, width, height }
  })

  const letters = lines.filter(({ width, height }) => width > 4 && height >= 6)

  if (letters.length !== 1) {
    return null
  }

  const [{ top, bottom, left, right, height: capHeight }] = letters

  if (capHeight > 20) {
    return null
  }

  const below = lines.find((line) => line.top > bottom)

  return {
    text,
    x: (left + right) / 2 / scale,
    top: top / scale,
    baseline: bottom / scale,
    capHeight,
    ...(below && { end: below.top / scale }),
  }
}

/** Lists icons that are made of text or have a caption. Unclear ones are left out. */
export function findTextIcons(firmware: Firmware, font: OsdFont): TextIcon[] {
  const { tile, glyphs } = font

  return glyphs.flatMap((pixels, index): TextIcon[] => {
    const art = textGlyph(firmware, index) ? null : symbolArt(firmware, index)

    if (!art) {
      return []
    }

    const drawn = drawnIcons.get(pixels)

    if (drawn) {
      return [{ ...drawn.icon, index }]
    }

    if (art.textColumns) {
      const first = index - art.column
      const parts = glyphs.slice(first, first + art.textColumns)
      const bright = parts.flatMap((part) => brightPixels(part, tile))

      return plainText(index, bright)
    }

    const bright = brightPixels(pixels, tile)

    if (art.letter && bright.length > 0) {
      const [main] = groupByColor(bright)
      const caption = findLetter(bright, tile, art.letter)

      return caption ? [{ index, color: textColor(main), caption }] : []
    }

    if (!art.captions) {
      return []
    }

    // Extra Betaflight pages have the picture and the words in the same color.
    const isExtraPage = firmware === 'betaflight' && index >= GLYPHS_PER_PAGE
    const hasPicture = (top: number) => bright.some(({ y }) => y < top)

    for (const group of groupByColor(bright)) {
      const isTinted = art.tint !== undefined && isSameColor(group[0].color, art.tint)
      const caption = findCaption(group, hasPicture, tile, art.captions, isExtraPage || isTinted)

      // Only one line of words can be redrawn.
      if (caption && isTinted && hasWordsAbove(group, caption, tile)) {
        return []
      }

      if (caption) {
        return [{ index, color: textColor(group), caption }]
      }
    }

    return art.words ? plainText(index, bright) : []
  })
}

/** Color that the words of an icon have in colorful fonts. Extra Betaflight pages have their own. */
export function wordTint(firmware: Firmware, index: number): Color | null {
  if (firmware === 'betaflight' && index >= GLYPHS_PER_PAGE) {
    return null
  }

  return symbolArt(firmware, index)?.tint ?? null
}

/** Changes the color of words of any color and keeps their dark edges. */
export function recolorWords(words: Uint8ClampedArray, color: Color) {
  const result = new Uint8ClampedArray(words)

  for (let i = 0; i < words.length; i += 4) {
    const brightness = Math.max(words[i], words[i + 1], words[i + 2]) / 255

    result.set(
      color.map((value) => value * brightness),
      i,
    )
  }

  return result
}

function replaceColor(pixels: Uint8ClampedArray, from: Color, to: Color) {
  const result = new Uint8ClampedArray(pixels)
  const brightest = Math.max(...from)

  for (let i = 0; i < pixels.length; i += 4) {
    const color: Color = [pixels[i], pixels[i + 1], pixels[i + 2]]

    if (!isSameColor(color, from)) {
      continue
    }

    const brightness = Math.max(...color) / brightest

    result.set(
      to.map((value) => value * brightness),
      i,
    )
  }

  return result
}

/** Changes the color of the pictures on one page. Parts with other colors stay as they are. */
export function recolorPictures(
  font: OsdFont,
  firmware: Firmware,
  page: number,
  from: Color,
  to: Color,
): GlyphChanges {
  const changes: GlyphChanges = new Map()
  const first = page * GLYPHS_PER_PAGE

  font.glyphs.slice(first, first + GLYPHS_PER_PAGE).forEach((glyph, offset) => {
    if (textGlyph(firmware, first + offset)) {
      return
    }

    const recolored = replaceColor(glyph, from, to)
    const drawn = drawnIcons.get(glyph)

    if (drawn) {
      const { icon, picture, words } = drawn

      drawnIcons.set(recolored, {
        icon,
        picture: picture && replaceColor(picture, from, to),
        words: words && replaceColor(words, from, to),
      })
    }

    changes.set(first + offset, recolored)
  })

  return changes
}

/** Lists the captions that a new font needs under its pictures. */
export function newCaptions(firmware: Firmware, count: number, isColorful: boolean): TextIcon[] {
  return Array.from({ length: count }, (_, index) => index).flatMap((index): TextIcon[] => {
    const text = symbolArt(firmware, index)?.captions?.[0]
    const color = isColorful ? wordTint(firmware, index) : null

    return text ? [{ index, color, caption: { text, ...CAPTION_PLACE } }] : []
  })
}

/** Lists all the icons with words that a new font needs. */
export function newWords(firmware: Firmware, count: number, isColorful: boolean): TextIcon[] {
  const whole = Array.from({ length: count }, (_, index) => index).filter(
    (index) => symbolArt(firmware, index)?.textColumns && !textGlyph(firmware, index),
  )

  return [
    ...newCaptions(firmware, count, isColorful),
    ...whole.map((index) => ({ index, color: isColorful ? wordTint(firmware, index) : null })),
  ]
}

/** Draws one image over another, both with straight alpha. */
function drawOver(base: Uint8ClampedArray, layer: Uint8ClampedArray) {
  for (let i = 0; i < base.length; i += 4) {
    const alpha = layer[i + 3] / 255
    const rest = (base[i + 3] / 255) * (1 - alpha)
    const total = alpha + rest

    if (total === 0) {
      continue
    }

    for (let channel = i; channel < i + 3; channel++) {
      base[channel] = (layer[channel] * alpha + base[channel] * rest) / total
    }

    base[i + 3] = total * 255
  }
}

function eraseCaption(glyph: Uint8ClampedArray, tile: TileSize, { top, end }: Caption) {
  const scale = tile.width / UNIT_WIDTH
  const rowAt = (y: number) => Math.min(tile.height, Math.max(0, Math.floor(y * scale)))
  const lastRow = end === undefined ? tile.height : rowAt(end - 1)
  const rowSize = tile.width * 4

  return new Uint8ClampedArray(glyph).fill(0, rowAt(top - 1) * rowSize, lastRow * rowSize)
}

export function joinCaption(
  icon: TextIcon,
  picture: Uint8ClampedArray,
  words: Uint8ClampedArray,
): Uint8ClampedArray {
  const result = new Uint8ClampedArray(picture)

  drawOver(result, words)
  drawnIcons.set(result, { icon, picture, words })

  return result
}

const FAINT_FROM = 50
const EDGE_WIDTH = 1.5

/** Takes the words of an icon without the picture, even if it continues behind them. */
export function captionWords(glyph: Uint8ClampedArray, tile: TileSize, icon: TextIcon) {
  const known = drawnIcons.get(glyph)?.words

  if (known || !icon.caption) {
    return known
  }

  const wordsColor = icon.color ?? [255, 255, 255]
  const picture = eraseCaption(glyph, tile, icon.caption)
  const isInWords = ({ x, y }: Pixel) => picture[(y * tile.width + x) * 4 + 3] === 0

  const letters = brightPixels(glyph, tile).filter(
    (pixel) => isInWords(pixel) && isSameColor(pixel.color, wordsColor),
  )

  // The shadow and the outline of the letters are dark, so they are told by distance.
  const reach = Math.ceil((EDGE_WIDTH * tile.width) / UNIT_WIDTH)
  const nearby = new Set<number>()

  for (const { x, y } of letters) {
    for (let row = y - reach; row <= Math.min(tile.height - 1, y + reach); row++) {
      for (let column = x - reach; column <= x + reach; column++) {
        if (column >= 0 && column < tile.width) {
          nearby.add(row * tile.width + column)
        }
      }
    }
  }

  const words = new Uint8ClampedArray(glyph)

  for (let i = 0; i < words.length; i += 4) {
    const color: Color = [words[i], words[i + 1], words[i + 2]]
    const isVisible = (Math.max(...color) * words[i + 3]) / 255 > FAINT_FROM
    const isPicture = picture[i + 3] > 0 || (isVisible && !isSameColor(color, wordsColor))

    if (isPicture || !nearby.has(i / 4)) {
      words.fill(0, i, i + 4)
    }
  }

  return words
}

export function* renderTextIcons(
  font: OsdFont,
  firmware: Firmware,
  icons: TextIcon[],
  style: TextStyle,
): Steps<GlyphChanges> {
  const { tile } = font

  const images = yield* renderTiles(tile, icons.length, style.effect, (context, position) => {
    const { index, caption, color: ownColor } = icons[position]
    const page = Math.floor(index / GLYPHS_PER_PAGE)
    const color = ownColor ? `rgb(${ownColor.join(' ')})` : (style.colors[page] ?? style.colors[0])

    context.fillStyle = color
    context.strokeStyle = color

    if (caption) {
      drawLabel(context, caption.text, { ...style, ...caption, maxWidth: 22 })

      return
    }

    context.translate(0, style.offsetY)
    const art = symbolArt(firmware, index)

    if (art) {
      drawArtwork(
        { ...art, draw: art.words ?? art.draw },
        { context, text: style, color, isColorful: false },
      )
    }
  })

  return new Map(
    icons.map((icon, position) => {
      const { index, caption } = icon
      const image = images[position]

      if (!caption) {
        drawnIcons.set(image, { icon })

        return [index, image]
      }

      const glyph = font.glyphs[index]
      const picture = drawnIcons.get(glyph)?.picture ?? eraseCaption(glyph, tile, caption)

      return [index, joinCaption(icon, picture, image)]
    }),
  )
}
