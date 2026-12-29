import type { Cell, Display } from '../osd/display'
import type { SmoothHorizon } from '../osd/horizon'
import type { Ribbon } from '../osd/ribbon'
import type { Values } from '../values'

/** The OSD is drawn this often. */
export const FRAMES_PER_SECOND = 10

/** The number of the OSD frame at a time of the log. */
export const osdFrameAt = (time: number) => Math.floor(time * FRAMES_PER_SECOND)

/** The OSD of a flight. */
export interface LogScene {
  /** The number of the frame that is shown at a time. */
  frameAt: (time: number) => number
  /** Frames in a row carry their averages on, as in the firmware. */
  cellsAt: (frame: number) => Map<number, Cell>
  /** Without them everything is in the cells, as in the goggles. */
  horizonAt: ((time: number) => SmoothHorizon) | null
  ribbonsAt: ((time: number) => Ribbon[]) | null
}

export interface SceneOptions {
  /** The text of the layout. The values can be changed after it was read. */
  source: string
  values: Values
  screen: number
  display: Display
  isSmooth: boolean
  /** This altitude and higher ones are not shown, in meters. */
  altitudeLimit: number
}
