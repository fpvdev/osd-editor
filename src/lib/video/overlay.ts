import type { Area } from '../osd/display'
import type { OsdContext } from '../osd/paint'

/** A picture in the OSD that is not made of the characters of the font. */
export interface Overlay {
  /** Its cells on the display. */
  area: Area
  /** Draws from the corner of the area, in the pixels of the picture. */
  paint: (context: OsdContext, time: number) => void
}
