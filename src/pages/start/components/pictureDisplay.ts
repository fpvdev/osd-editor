import { FHD_TILE, type OsdFont } from '@/lib/font/types'
import { PICTURE, type Display } from '@/lib/osd/display'

/** Goggles have more cells, but the pictures are small. The cells are in the middle. */
export function pictureDisplay(
  columns: number,
  rows: number,
  [cellWidth, cellHeight]: [number, number],
): Display {
  const grid = { x: 0, y: 0, columns, rows }

  return {
    ...grid,
    cellWidth,
    cellHeight,
    left: (PICTURE.width - columns * cellWidth) / 2,
    top: (PICTURE.height - rows * cellHeight) / 2,
    visible: grid,
  }
}

/** Shows the camera alone until the font is ready. */
export const NO_FONT: OsdFont = { format: 'new', tile: FHD_TILE, glyphs: [] }
