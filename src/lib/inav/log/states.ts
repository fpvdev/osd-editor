import type { Blackbox } from '../../blackbox/blackbox'
import type { ModeKinds } from '../../log/modes'
import { seriesOf, valueAt } from '../../log/series'

import { BOX, BOX2, hasBit, MODE, STATE } from './flags'
import {
  isAltitudeHeld,
  isAutoLanding,
  isCourseHeld,
  isInMission,
  isLaunching,
  isPositionHeld,
  isReturning,
} from './navigation'

/** failsafePhase_e */
const FAILSAFE = { returning: 3, landing: 4 }

/** What the flight controller does at a moment. */
export interface States {
  /** Bits of MODE, STATE, BOX and BOX2. */
  modes: number
  states: number
  boxes: number
  boxes2: number
  navigation: number
  failsafePhase: number
  isReceiving: boolean
  waypoint: number
  isAirplane: boolean
  isLanded: boolean
}

/** Versions before INAV 8 do not write the modes, but they follow from the rest. */
function guessModes({ boxes, boxes2, navigation, failsafePhase }: States) {
  const isFailsafe =
    hasBit(boxes, BOX.failsafe) ||
    failsafePhase === FAILSAFE.returning ||
    failsafePhase === FAILSAFE.landing

  const modes: [bit: number, isOn: boolean][] = [
    [MODE.angle, hasBit(boxes, BOX.angle)],
    [MODE.horizon, hasBit(boxes, BOX.horizon)],
    [MODE.headFree, hasBit(boxes, BOX.headFree)],
    [MODE.manual, hasBit(boxes, BOX.manual) && navigation <= 1],
    [MODE.failsafe, isFailsafe],
    [MODE.turtle, hasBit(boxes2, BOX2.turtle)],
    [MODE.soaring, hasBit(boxes2, BOX2.soaring)],
    [MODE.angleHold, hasBit(boxes2, BOX2.angleHold)],
    [MODE.altitudeHold, isAltitudeHeld(navigation)],
    [MODE.positionHold, isPositionHeld(navigation)],
    [MODE.courseHold, isCourseHeld(navigation)],
    [MODE.return, isReturning(navigation)],
    [MODE.waypoints, isInMission(navigation)],
    [MODE.launch, isLaunching(navigation)],
    [MODE.autoLanding, isAutoLanding(navigation)],
  ]

  return modes.reduce((flags, [bit, isOn]) => (isOn ? flags | (1 << bit) : flags), 0)
}

export function readStates({ main, slow }: Blackbox) {
  const navigation = seriesOf(main, 'navState')
  const modes = seriesOf(slow, 'activeFlightModeFlags')
  const states = seriesOf(slow, 'stateFlags')
  const boxes = seriesOf(slow, 'flightModeFlags')
  const boxes2 = seriesOf(slow, 'flightModeFlags2')
  const failsafePhase = seriesOf(slow, 'failsafePhase')
  const isReceiving = seriesOf(slow, 'rxSignalReceived')
  const waypoint = seriesOf(slow, 'activeWpNumber')

  return (time: number): States => {
    const flags = valueAt(states, time, 0)

    const known = {
      modes: valueAt(modes, time, 0),
      states: flags,
      boxes: valueAt(boxes, time, 0),
      boxes2: valueAt(boxes2, time, 0),
      navigation: valueAt(navigation, time, 0),
      failsafePhase: valueAt(failsafePhase, time, 0),
      isReceiving: valueAt(isReceiving, time, 1) !== 0,
      waypoint: valueAt(waypoint, time, 0),
      isAirplane: hasBit(flags, STATE.isAirplane),
      isLanded: hasBit(flags, STATE.isLanded),
    }

    return modes.times.length > 0 ? known : { ...known, modes: guessModes(known) }
  }
}

/** A return that a mission began, which only ends with the mission. */
export const isMissionReturn = ({ modes, navigation, boxes }: States) =>
  hasBit(modes, MODE.return) &&
  isReturning(navigation) &&
  hasBit(boxes, BOX.waypoints) &&
  !hasBit(boxes, BOX.return)

/** OSD_FLYMODE of osd.c */
export function modeName(state: States) {
  const { modes, isAirplane } = state
  const isOn = (mode: number) => hasBit(modes, mode)
  const isAltitudeOn = isOn(MODE.altitudeHold)

  const names: [isShown: boolean, name: string][] = [
    [isOn(MODE.autoLanding), 'LAND'],
    [isOn(MODE.failsafe), '!FS!'],
    [isOn(MODE.manual), 'MANU'],
    [isOn(MODE.sendTo) && !isOn(MODE.waypoints), 'GEO '],
    [isOn(MODE.turtle), 'TURT'],
    [isOn(MODE.return), isMissionReturn(state) ? 'WRTH' : 'RTH '],
    [isOn(MODE.positionHold), isAirplane ? 'LOTR' : 'HOLD'],
    [isOn(MODE.courseHold), isAltitudeOn ? 'CRUZ' : 'CRSH'],
    [isOn(MODE.waypoints), ' WP '],
    // Multirotors show it as a message.
    [isAltitudeOn && isAirplane, ' AH '],
    [isOn(MODE.angle), 'ANGL'],
    [isOn(MODE.horizon), 'HOR '],
    [isOn(MODE.angleHold), 'ANGH'],
  ]

  return names.find(([isShown]) => isShown)?.[1] ?? 'ACRO'
}

export const MODE_KINDS: ModeKinds = {
  manual: ['ACRO', 'MANU', 'TURT'],
  assisted: ['ANGL', 'HOR', 'ANGH'],
  altitude: ['AH'],
  position: ['HOLD', 'LOTR'],
  cruise: ['CRUZ', 'CRSH'],
  mission: ['WP', 'GEO'],
  return: ['RTH', 'WRTH', '!FS!'],
  landing: ['LAND'],
}
