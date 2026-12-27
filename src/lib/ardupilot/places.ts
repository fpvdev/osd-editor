import { ELEMENT_IDS, type ElementId } from './draw'
import type { Params } from './params'

export type Places = Partial<Record<ElementId, [x: number, y: number]>>

/** Parameters of a first screen that has only these elements. */
export const placeParams = (places: Places): Params =>
  new Map(
    ELEMENT_IDS.flatMap((id): [string, number][] => {
      const [x, y] = places[id] ?? [0, 0]

      return [
        [`OSD1_${id}_EN`, places[id] ? 1 : 0],
        [`OSD1_${id}_X`, x],
        [`OSD1_${id}_Y`, y],
      ]
    }),
  )
