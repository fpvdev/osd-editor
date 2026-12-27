interface Character {
  x: number
  y: number
  glyph: number
  isBlinking: boolean
}

/** Where every element is drawn on its own. */
export const PLACE = { x: 20, y: 9 }

const PAGE = 256
const BLANK = 32

/** Lists the visible characters as "x,y:glyph", the blinking ones with an exclamation mark. */
export function describeFrame(characters: Iterable<Character>) {
  const cells = new Map<string, string>()

  for (const { x, y, glyph, isBlinking } of characters) {
    const cell = `${x},${y}`
    const isVisible = glyph > 0 && glyph % PAGE !== BLANK

    cells.set(cell, isVisible ? `${cell}:${glyph.toString(16)}${isBlinking ? '!' : ''}` : '')
  }

  return [...cells.values()].filter(Boolean).sort().join(' ')
}
