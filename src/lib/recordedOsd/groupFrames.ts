/** The characters of a frame, row by row. Empty places are zeros. */
export type Glyphs = Uint16Array

/** Frames have the same screen when they use this part of the places that most of them use. */
const SIMILAR = 0.5
/** The last one gets the rest of the frames. */
const MAX_SCREENS = 8

const isEmpty = (frame: Glyphs) => frame.every((glyph) => glyph === 0)

/** Finds the places that most of the frames use. */
function usualPlaces(frames: Glyphs[]) {
  const uses = new Uint32Array(frames[0]?.length ?? 0)

  for (const frame of frames) {
    for (let position = 0; position < frame.length; position++) {
      if (frame[position]) {
        uses[position]++
      }
    }
  }

  return [...uses.keys()].filter((position) => uses[position] >= frames.length * SIMILAR)
}

/**
 * Tells which frames show the same screen. The screen of the flight usually is the first one, and it
 * gets the empty frames too.
 */
export function groupFrames(frames: Glyphs[]) {
  const groups: Glyphs[][] = []
  let rest = frames

  while (rest.length > 0) {
    const places = usualPlaces(rest.filter((frame) => !isEmpty(frame)))
    const isLast = places.length === 0 || groups.length === MAX_SCREENS - 1

    const isSimilar = (frame: Glyphs) =>
      isLast ||
      isEmpty(frame) ||
      places.filter((position) => frame[position]).length >= places.length * SIMILAR

    groups.push(rest.filter(isSimilar))
    rest = rest.filter((frame) => !isSimilar(frame))
  }

  return groups
}
