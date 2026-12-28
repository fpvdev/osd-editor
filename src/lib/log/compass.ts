import type { Ribbon } from '../osd/ribbon'

/** How many glyphs the compass has for a turn and shows, and which one is in the middle. */
export const COMPASS_TURN = 16
const COMPASS_WIDTH = 9
export const COMPASS_MIDDLE = 4

/** Glyphs at the ends appear and disappear over so many cells. */
export const FADE = 1.5

const TURN = 2 * Math.PI

interface CompassOptions {
  /** The glyphs of a turn, beginning with the north. */
  turn: number[]
  /** The first cell. */
  x: number
  y: number
  /** Radians. */
  yawAt: (time: number) => number
}

/** A compass that moves without steps. All firmwares have the same one. */
export function createCompass({ turn, x, y, yawAt }: CompassOptions) {
  // Two turns in a row, so that every part of the compass can be cut out.
  const glyphs = [...turn, ...turn]

  return (time: number): Ribbon => {
    const turns = yawAt(time) / TURN - COMPASS_MIDDLE / COMPASS_TURN

    return {
      glyphs,
      x,
      y,
      visible: COMPASS_WIDTH,
      start: (turns - Math.floor(turns)) * COMPASS_TURN,
      fades: [FADE, FADE],
    }
  }
}
