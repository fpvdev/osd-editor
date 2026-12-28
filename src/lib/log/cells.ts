import { placeGlyphs, type Display, type DrawnElement } from '../osd/display'

import type { LogScene } from './scene'

/** After so many frames the averages do not depend on where the drawing began. */
const WARM_UP_FRAMES = 20

/**
 * Puts the frames of the OSD into the cells. Frames in a row carry their averages on, and for others
 * the drawing starts anew some frames earlier.
 */
export function createCells(
  start: () => (frame: number) => DrawnElement[],
  display: Display,
): LogScene['cellsAt'] {
  let draw = start()
  let previous: number | null = null

  return (frame) => {
    if (previous === null || frame !== previous + 1) {
      draw = start()

      for (let i = WARM_UP_FRAMES; i > 0; i--) {
        draw(frame - i)
      }
    }

    previous = frame

    return placeGlyphs(draw(frame), display)
  }
}
