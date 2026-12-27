import { PICTURE, type Cell, type Display } from './display'

/** Seconds of the flight where the elements show how large they become. */
export const SAMPLE_TIMES = Array.from({ length: 16 }, (_, i) => i * 4.3)

/** Where the artificial horizon of a firmware is, in cells and radians. */
export interface Horizon {
  x: number
  y: number
  roll: number
  /** Rows between the center and the horizon, positive when the horizon is below. */
  offset: number
}

/** Draws a moment of the flight and returns the glyphs by their position on the display. */
export type DrawFrame = (time: number, isBlinkHidden: boolean) => Map<number, Cell>

/** Something to show in the goggles, whichever firmware draws it. */
export interface Scene {
  display: Display
  /** Seconds from one blink to the next. */
  blinkPeriod: number
  /** Firmwares carry values from frame to frame, so every run of the preview starts anew. */
  start: (time: number, fontPages: number) => DrawFrame
  horizonAt: (time: number) => Horizon
}

/** A sky and ground split that continues the line of the artificial horizon. */
export function horizonBackground(display: Display, width: number, horizon: Horizon) {
  const { left, top, cellWidth, cellHeight } = display
  const { height } = PICTURE
  const angle = Math.PI - horizon.roll
  const [x, y] = [Math.sin(angle), -Math.cos(angle)]
  const fromCenterX = left + (horizon.x + 0.5) * cellWidth - PICTURE.width / 2
  const fromCenterY = top + (horizon.y + 0.5 + horizon.offset) * cellHeight - height / 2
  const length = Math.abs(width * x) + Math.abs(height * y)
  const split = 50 + ((fromCenterX * x + fromCenterY * y) / length) * 100

  return `linear-gradient(${angle.toFixed(4)}rad, oklch(0.55 0.1 250), oklch(0.8 0.05 230) ${split.toFixed(2)}%, oklch(0.5 0.05 140) ${(split + 0.3).toFixed(2)}%, oklch(0.36 0.05 130))`
}
