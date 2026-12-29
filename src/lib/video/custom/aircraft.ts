import type { FlightLog } from '../../log/flightLog'
import { courseOf, flownSpan, readPath, type FlightPath, type LogSpan } from '../../log/flightPath'
import type { Positions } from '../../log/positions'
import { createSteady } from '../../log/steady'
import type { IconSetting } from '../../osd/model'

import type { FlightPart } from './customGroup'
import { AIRCRAFT, type AircraftId } from './paintMarks'

/** Instead of the number of an icon. */
export const AS_IN_LOG = -1

export const aircraftOf = (icon: number, flight: FlightLog): AircraftId =>
  AIRCRAFT[icon]?.id ?? flight.aircraft ?? 'dot'

export const aircraftSetting = (setting: string, value: AircraftId): IconSetting => ({
  name: 'Aircraft',
  label: 'Aircraft',
  options: AIRCRAFT,
  value,
  change: (id) => [[setting, AIRCRAFT.findIndex((option) => option.id === id)]],
})

/** Radians. A map does not turn when the nose moves less. */
const HEADING_SLACK = Math.PI / 18

interface KnownPath {
  span: LogSpan
  path: FlightPath
  /** Radians from north. */
  headingAt: (time: number) => number
  /** The heading without small turns. */
  steadyHeadingAt: (time: number) => number
}

/** The look is changed often, and the path stays the same. */
const lastPaths = new WeakMap<Positions, KnownPath>()

/** The path of the aircraft and where its nose points. */
export function pathOf({ flight, span: shown }: FlightPart): KnownPath {
  const positions = flight.positions!
  const span = flownSpan(flight, shown)
  const last = lastPaths.get(positions)

  if (last && last.span.from === span.from && last.span.to === span.to) {
    return last
  }

  const path = readPath(positions, flight.missions, span)
  const headingAt = flight.headingAt ?? courseOf(path)

  const steadyHeadingAt = createSteady({
    valueAt: headingAt,
    start: span.from,
    end: span.to,
    slack: HEADING_SLACK,
    turn: 2 * Math.PI,
  })

  const known = { span, path, headingAt, steadyHeadingAt }

  lastPaths.set(positions, known)

  return known
}
