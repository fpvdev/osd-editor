import { writtenGlyphs, type DrawnElement } from '../display'

import { describeFrame } from './frame'

const cellsOf = (elements: DrawnElement[]) =>
  new Map(
    elements.flatMap((element) =>
      [...writtenGlyphs(element)].map(({ x, y, glyph }) => [`${x},${y}`, { x, y, glyph }]),
    ),
  )

/** Describes what is drawn in the same way as the frames of the original code. */
export function describeDrawing(draw: (isBlinkHidden: boolean) => DrawnElement[]) {
  const steady = cellsOf(draw(true))

  const characters = [...cellsOf(draw(false))].map(([cell, character]) => ({
    ...character,
    isBlinking: steady.get(cell)?.glyph !== character.glyph,
  }))

  return describeFrame(characters)
}
