import { indexAt } from '../log/series'
import type { Cell, Grid } from '../osd/display'
import type { Values } from '../values'
import type { OsdScreen } from '../video/layer'

import type { ArrangedRecording } from './arrangeRecordings'
import type { Glyphs } from './groupFrames'
import { placeOf, readElement } from './recordedModel'
import type { RecordedElement, RecordedScreen } from './splitElements'

/** Puts the characters of frames where their elements are now. */
function createArranger({ elements, elementAt }: RecordedScreen, values: Values, grid: Grid) {
  const { columns, rows } = grid

  const moveOf = (element: RecordedElement) => {
    const usual = placeOf(element, columns)
    const { x, y } = readElement(values, element, columns)

    return { x: x - usual.x, y: y - usual.y }
  }

  const moves = new Map(
    elements
      .filter((element) => readElement(values, element, columns).isEnabled)
      .map((element) => [element, moveOf(element)]),
  )

  return (glyphs: Glyphs) => {
    const cells = new Map<number, Cell>()

    for (const [position, glyph] of glyphs.entries()) {
      const element = glyph ? elementAt(position, glyph) : undefined
      const move = element && moves.get(element)

      if (!move) {
        continue
      }

      const x = (position % columns) + move.x
      const y = Math.floor(position / columns) + move.y
      const isInside = x >= 0 && x < columns && y >= 0 && y < rows

      // The other elements are over the drawings, as in the goggles.
      if (isInside && !(element.isDrawing && cells.has(y * columns + x))) {
        cells.set(y * columns + x, { id: element.id, glyph })
      }
    }

    return cells
  }
}

/** The number of the frame that is shown at a time. */
export const recordedFrameAt = ({ times }: ArrangedRecording, time: number) =>
  Math.max(0, indexAt(times, time))

/** Draws a recording with the changes of its elements. */
export function createRecordedScreen(recording: ArrangedRecording, values: Values): OsdScreen {
  const { display, screens, screenOf, glyphsOf } = recording
  const arrangers = screens.map((screen) => createArranger(screen, values, display))

  return {
    display,
    scene: {
      frameAt: (time) => recordedFrameAt(recording, time),
      cellsAt: (frame) => arrangers[screenOf(frame)](glyphsOf(frame)),
      horizonAt: null,
      ribbonsAt: null,
    },
    overlays: [],
  }
}
