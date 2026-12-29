import type { FlightLog } from '../log/flightLog'
import type { Display } from '../osd/display'
import type { OsdModel } from '../osd/model'
import type { Values } from '../values'

import { ATTITUDE } from './custom/attitude'
import {
  areaOf,
  isShown,
  outerPlaces,
  readElement,
  writeElement,
  type CustomGroup,
  type FlightPart,
} from './custom/customGroup'
import { MINI_MAP } from './custom/miniMap'
import { SPEEDOMETERS } from './custom/speedometer'
import { STICKS } from './custom/sticks'
import { TRACK } from './custom/track'
import type { Overlay } from './overlay'

/** Marks what no firmware knows, so it is kept next to the text of a layout. */
const PREFIX = 'CUSTOM_'

/** The last ones are drawn over the others. */
const GROUPS = [ATTITUDE, SPEEDOMETERS, MINI_MAP, TRACK, STICKS]

const LABELS: Record<string, string> = Object.assign({}, ...GROUPS.map(({ labels }) => labels))

const idsOf = ({ labels }: CustomGroup) => Object.keys(labels)

const IDS = GROUPS.flatMap(idsOf)
const GROUP_BY_ID = new Map(GROUPS.flatMap((group) => idsOf(group).map((id) => [id, group])))

const isCustomSetting = (name: string) => name.startsWith(PREFIX)

/** Adds elements that only the video has. */
export function withCustomElements(model: OsdModel, display: Display, flight: FlightLog): OsdModel {
  return {
    ...model,
    labels: { ...model.labels, ...LABELS },
    groups: [{ label: 'Custom', ids: GROUPS.toReversed().flatMap(idsOf) }, ...model.groups],
    background: new Set([...model.background, ...IDS]),
    elements: [...model.elements, ...IDS],
    nameOf: (screen, id) => (GROUP_BY_ID.has(id) ? 'Only in the video' : model.nameOf(screen, id)),
    elementOf: (values, screen, id) => {
      const group = GROUP_BY_ID.get(id)

      return group ? readElement(group, values, id, display) : model.elementOf(values, screen, id)
    },
    changeElement: (values, screen, id, change) => {
      const group = GROUP_BY_ID.get(id)

      if (!group) {
        return model.changeElement(values, screen, id, change)
      }

      const changed = { ...readElement(group, values, id, display), ...change }

      return writeElement(id, changed, group.sizeOf(values, display), display)
    },
    *drawSamples(values, screen, shown) {
      yield* model.drawSamples(values, screen, shown)

      yield [...GROUP_BY_ID].map(([id, group]) => {
        const { rows, columns } = group.sizeOf(values, display)
        const { x, y } = readElement(group, values, id, display)

        // Any character marks the cells as taken.
        const writes = Array.from({ length: rows }, (_, row) => ({
          x,
          y: y + row,
          page: 0,
          text: '#'.repeat(columns),
        }))

        return { id, writes }
      })
    },
    custom: GROUPS.map((group) => ({
      ids: new Set(idsOf(group)),
      isRestyled: (before, values) =>
        group.shared.some((name) => before.get(name) !== values.get(name)),
      placesOf: (values) => outerPlaces(group.sizeOf(values, display), display),
      areaOf: (values, id) => areaOf(group, values, id, display),
      settings: (values) => group.settings(values, display, flight),
    })),
  }
}

/** What the log has no data for, also among the elements of the video. */
export function missingElements(flight: FlightLog): ReadonlySet<string> {
  const unknown = [...GROUP_BY_ID].filter(([id, group]) => !group.isInLog(flight, id))

  return new Set([...flight.missing, ...unknown.map(([id]) => id)])
}

const shownIn = (values: Values, flight: FlightLog) =>
  [...GROUP_BY_ID].filter(([id, group]) => isShown(values, id) && group.isInLog(flight, id))

/** Names the authors of the pictures in the video. */
export const creditOf = (values: Values, flight: FlightLog) =>
  shownIn(values, flight)
    .flatMap(([, group]) => group.creditOf?.(values) ?? [])
    .join('\n')

/** Draws the elements of the video. */
export function createOverlays(values: Values, display: Display, part: FlightPart): Overlay[] {
  return shownIn(values, part.flight).map(([id, group]) => ({
    area: areaOf(group, values, id, display),
    ...group.createPainter(values, id, display, part),
  }))
}

/** Loads what the elements show from the internet. */
export async function loadOverlays(overlays: Overlay[], signal: AbortSignal) {
  await Promise.all(overlays.map(({ load }) => load?.(signal)))
}

/** The settings of the shown custom elements. When all are hidden, there is nothing to save. */
export function customSettings(values: Values): Values {
  const hasShown = IDS.some((id) => isShown(values, id))

  return new Map(hasShown ? [...values].filter(([name]) => isCustomSetting(name)) : [])
}

export const withoutCustom = (values: Values): Values =>
  new Map([...values].filter(([name]) => !isCustomSetting(name)))
