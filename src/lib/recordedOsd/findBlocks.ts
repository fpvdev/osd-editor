import type { Grid } from '../osd/display'

import type { Glyphs } from './groupFrames'
import { HOME_DIRECTION, type Meanings } from './meanings'

/** Places in a row that belong together. */
export interface Block {
  y: number
  from: number
  to: number
}

/** What a place shows most of the time. */
type Use = 'icon' | 'arrow' | 'unit' | 'slash' | 'letter' | 'character'

/** Characters with a larger gap belong to different elements. */
const MAX_GAP = 1
/** A number that is aligned to the right leaves more empty places after its icon. */
const MAX_ICON_GAP = 3
/** Units have fewer letters. */
const WORD_LETTERS = 3

function useOfCharacter(character: string): Use {
  if (character === '/') {
    return 'slash'
  }

  return /[A-Z]/.test(character) ? 'letter' : 'character'
}

/** Null for the places that are always empty or only have a part of a drawing. */
function usesOf(frames: Glyphs[], size: number, { meaningOf, characterOf }: Meanings) {
  const counts = Array.from({ length: size }, () => new Map<Use, number>())

  const useOf = (glyph: number): Use | null => {
    const meaning = meaningOf(glyph)

    if (!meaning) {
      return useOfCharacter(characterOf(glyph))
    }

    if (meaning.role === 'drawing') {
      return null
    }

    return meaning.label === HOME_DIRECTION ? 'arrow' : meaning.role
  }

  for (const frame of frames) {
    for (let position = 0; position < size; position++) {
      const use = frame[position] ? useOf(frame[position]) : null

      if (use) {
        counts[position].set(use, (counts[position].get(use) ?? 0) + 1)
      }
    }
  }

  return counts.map((uses) => [...uses].toSorted(([, a], [, b]) => b - a)[0]?.[0] ?? null)
}

/** An element ends before the icon of the next one, or after its unit. */
function isBorder(uses: (Use | null)[], right: Use) {
  const left = uses.at(-1)

  if (left === 'arrow' || right === 'arrow') {
    return true
  }

  if (right === 'icon') {
    return left !== 'icon'
  }

  // A message can have a number with its unit inside.
  const isMessage = uses.filter((use) => use === 'letter').length >= WORD_LETTERS

  return left === 'unit' && right !== 'unit' && right !== 'slash' && !isMessage
}

/** Cuts the rows of a screen where the characters stop to belong together. */
export function findBlocks(frames: Glyphs[], { columns, rows }: Grid, meanings: Meanings) {
  const uses = usesOf(frames, columns * rows, meanings)
  const blocks: Block[] = []

  for (let y = 0; y < rows; y++) {
    const row = uses.slice(y * columns, (y + 1) * columns)
    let last: Block | null = null

    for (const [x, use] of row.entries()) {
      if (!use) {
        continue
      }

      const lastUses: (Use | null)[] = last ? row.slice(last.from, last.to + 1) : []
      const isOnlyIcon = lastUses.every((lastUse) => lastUse === 'icon' || lastUse === null)
      const maxGap = isOnlyIcon ? MAX_ICON_GAP : MAX_GAP

      if (last && x - last.to - 1 <= maxGap && !isBorder(lastUses, use)) {
        last.to = x
      } else {
        last = { y, from: x, to: x }
        blocks.push(last)
      }
    }
  }

  return blocks
}
