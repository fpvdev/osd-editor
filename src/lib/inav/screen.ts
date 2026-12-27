import { LINE, writtenGlyphs, type DrawnElement, type Grid } from '../osd/display'
import { toWrites, type Drawing, type Layout } from '../osd/firmware'

import { ELEMENTS } from './draw'
import { ELEMENT_IDS, type ElementId } from './elements'
import {
  drawHorizon,
  drawHud,
  drawMap,
  drawMapReference,
  drawMapScale,
  drawSidebars,
  type Memory,
  type Screen,
} from './hud'
import type { Readings } from './readings'
import type { Settings } from './settings'

type DrawAround = (
  readings: Readings,
  settings: Settings,
  screen: Screen,
  memory: Memory,
) => Drawing

/** Elements that have to know what is on the screen already. Most of them have a fixed position. */
const AROUND: { id: ElementId; draw: DrawAround; isPlaced?: boolean }[] = [
  ...(['MAP_NORTH', 'MAP_TAKEOFF', 'RADAR'] as const).map((id) => ({
    id,
    draw: (...args: Parameters<DrawAround>) => drawMap(id, ...args),
  })),
  {
    id: 'MAP_SCALE',
    draw: (_, settings, __, memory) => drawMapScale(settings, memory),
    isPlaced: true,
  },
  { id: 'MAP_REFERENCE', draw: (_, __, ___, memory) => drawMapReference(memory), isPlaced: true },
  { id: 'HORIZON_SIDEBARS', draw: drawSidebars },
  { id: 'CROSSHAIRS', draw: drawHud },
  { id: 'ARTIFICIAL_HORIZON', draw: drawHorizon },
]

export function drawOsd(
  { elements, settings }: Layout<ElementId, Settings>,
  readings: Readings,
  grid: Grid,
  memory: Memory,
  isBlinkHidden: boolean,
): DrawnElement<ElementId>[] {
  const placements = new Map(elements.map((element) => [element.id, element]))
  const drawn: DrawnElement<ElementId>[] = []
  const occupied = new Set<number>()

  const add = (id: ElementId, place: { x: number; y: number }, drawing: Drawing) => {
    // Hidden characters still keep others away.
    for (const { x, y, isBlank } of writtenGlyphs({
      id,
      writes: toWrites(place, drawing, false),
    })) {
      if (!isBlank) {
        occupied.add(y * LINE + x)
      }
    }

    const writes = toWrites(place, drawing, isBlinkHidden)

    if (writes.length > 0) {
      drawn.push({ id, writes })
    }
  }

  for (const id of ELEMENT_IDS) {
    const placement = placements.get(id)
    const draw = ELEMENTS[id]

    if (placement && draw) {
      add(id, placement, draw(readings, settings))
    }
  }

  const screen: Screen = { ...grid, isBlank: (x, y) => !occupied.has(y * LINE + x) }

  for (const { id, draw, isPlaced } of AROUND) {
    const placement = placements.get(id)

    if (placement) {
      add(id, isPlaced ? placement : { x: 0, y: 0 }, draw(readings, settings, screen, memory))
    }
  }

  // The horizon goes around the crosshair and the sidebars, but INAV draws them after it.
  const isOnTop = ({ id }: DrawnElement<ElementId>) =>
    id === 'CROSSHAIRS' || id === 'HORIZON_SIDEBARS'

  return [...drawn.filter((element) => !isOnTop(element)), ...drawn.filter(isOnTop)]
}
