import type { Grid } from '../osd/display'

import { findBlocks, type Block } from './findBlocks'
import { groupFrames, type Glyphs } from './groupFrames'
import { STICKS, type Meanings } from './meanings'
import { nameBlock, quote, readText, type ElementName } from './nameBlock'

/** Characters of a recording that belong together. */
export interface RecordedElement extends ElementName {
  id: string
  /** Takes the place of all others for a time, such as the statistics after the flight. */
  isScreen: boolean
  /** Has other elements behind or over it, such as the horizon. */
  isDrawing: boolean
  /** All places that it takes at some time, as y * columns + x. */
  cells: Set<number>
}

/** The elements that are shown at the same time. */
export interface RecordedScreen {
  elements: RecordedElement[]
  elementAt: (position: number, glyph: number) => RecordedElement | undefined
}

const WORDS = /[A-Z0-9][A-Z0-9 ]*/i

/** Tables and messages have no icons. */
const hasIcons = (frames: Glyphs[], { meaningOf }: Meanings) =>
  frames.some((frame) => frame.some((glyph) => glyph > 0 && meaningOf(glyph)?.role === 'icon'))

/** Finds the places of the parts that make a drawing. */
function findDrawings(frames: Glyphs[], { meaningOf }: Meanings) {
  const drawings = new Map<string, Set<number>>()

  for (const frame of frames) {
    for (let position = 0; position < frame.length; position++) {
      const meaning = frame[position] ? meaningOf(frame[position]) : undefined

      if (meaning?.role === 'drawing') {
        const cells = drawings.get(meaning.label) ?? new Set()

        drawings.set(meaning.label, cells.add(position))
      }
    }
  }

  return drawings
}

/** Tells the sticks apart, as they have the same symbols. A single one keeps the common name. */
function stickNames(cells: Set<number>, columns: number) {
  const used = [...new Set([...cells].map((position) => position % columns))].toSorted(
    (a, b) => a - b,
  )

  const second = used.find((x, i) => i > 0 && x - used[i - 1] > 1)

  return (position: number) => {
    if (second === undefined) {
      return STICKS
    }

    return position % columns < second ? 'Left stick overlay' : 'Right stick overlay'
  }
}

/**
 * Finds the elements in the frames of a flight. Returns the screens and which of them every frame
 * has.
 */
export function splitElements(frames: Glyphs[], grid: Grid, meanings: Meanings, idPrefix = '') {
  const { columns } = grid
  const elements: RecordedElement[] = []

  const add = (element: Omit<RecordedElement, 'id' | 'cells'>) => {
    const added = { ...element, id: `${idPrefix} ${elements.length}`, cells: new Set<number>() }

    elements.push(added)

    return added
  }

  /** Several screens can have the same element. */
  const findSame = (label: string, { y, from, to }: Block) =>
    elements.find(
      (element) =>
        element.label === label &&
        [...element.cells].some((cell) => cell >= y * columns + from && cell <= y * columns + to),
    )

  const addBlock = (shown: Glyphs[], block: Block) => {
    const name = nameBlock(shown, columns, block, meanings)

    return findSame(name.label, block) ?? add({ ...name, isScreen: false, isDrawing: false })
  }

  const addDrawing = (label: string) =>
    elements.find((element) => element.isDrawing && element.label === label) ??
    add({ label, isKnown: true, text: '', isScreen: false, isDrawing: true })

  const splitScreen = (shown: Glyphs[]): RecordedScreen => {
    const owners = new Map<number, RecordedElement>()
    const drawn = new Map<string, RecordedElement>()
    const drawings = findDrawings(shown, meanings)
    const stickAt = stickNames(drawings.get(STICKS) ?? new Set(), columns)
    const drawingAt = (label: string, position: number) =>
      label === STICKS ? stickAt(position) : label

    for (const block of findBlocks(shown, grid, meanings)) {
      const element = addBlock(shown, block)

      for (let x = block.from; x <= block.to; x++) {
        element.cells.add(block.y * columns + x)
        owners.set(block.y * columns + x, element)
      }
    }

    for (const [label, cells] of drawings) {
      for (const position of cells) {
        const name = drawingAt(label, position)
        const element = drawn.get(name) ?? addDrawing(name)

        element.cells.add(position)
        drawn.set(name, element)
      }
    }

    return {
      elements: [...new Set([...drawn.values(), ...owners.values()])],
      elementAt: (position, glyph) => {
        const meaning = meanings.meaningOf(glyph)

        return meaning?.role === 'drawing'
          ? drawn.get(drawingAt(meaning.label, position))
          : owners.get(position)
      },
    }
  }

  /** Its rows would make no sense one by one. */
  const keepWhole = (shown: Glyphs[]): RecordedScreen => {
    const frame = shown[Math.floor(shown.length / 2)]
    const rows = Array.from({ length: grid.rows }, (_, y) =>
      readText(frame.subarray(y * columns, (y + 1) * columns), meanings),
    )
    const words = rows.join('\n').match(WORDS)?.[0].trim() ?? ''

    const element = add({
      label: words ? `Screen ${quote(words)}` : 'Another screen',
      isKnown: false,
      text: words,
      isScreen: true,
      isDrawing: false,
    })

    for (const glyphs of shown) {
      for (const [position, glyph] of glyphs.entries()) {
        if (glyph) {
          element.cells.add(position)
        }
      }
    }

    return { elements: [element], elementAt: () => element }
  }

  const groups = groupFrames(frames)

  const screens = groups.map((shown, i) =>
    i === 0 || hasIcons(shown, meanings) ? splitScreen(shown) : keepWhole(shown),
  )

  const numbers = new Map(groups.flatMap((shown, i) => shown.map((frame) => [frame, i])))

  return { screens, screenOfFrame: frames.map((frame) => numbers.get(frame)!) }
}
