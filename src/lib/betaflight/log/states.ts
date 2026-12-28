import type { Blackbox } from '../../blackbox/blackbox'
import { sessionFinder } from '../../blackbox/sessions'
import type { ModeKinds } from '../../log/modes'
import { seriesOf, valueAt } from '../../log/series'

type Box = 'angle' | 'horizon' | 'altitudeHold' | 'headFree' | 'passthrough' | 'failsafe'
type LaterBox = 'positionHold' | 'rescue' | 'chirp' | 'autopilot' | 'airMode' | 'crashFlip'

/** The bits of boxId_e, which are not the same in all versions. */
type Boxes = Partial<Record<Box | LaterBox, number>>

const FIRST_BOXES = { angle: 1, horizon: 2 }

const BOXES_4: Boxes = {
  ...FIRST_BOXES,
  headFree: 4,
  passthrough: 5,
  failsafe: 6,
  rescue: 7,
  airMode: 20,
  crashFlip: 27,
}

const BOXES_2025: Boxes = {
  ...FIRST_BOXES,
  altitudeHold: 4,
  headFree: 5,
  chirp: 6,
  passthrough: 7,
  failsafe: 8,
  positionHold: 9,
  rescue: 10,
  airMode: 23,
  crashFlip: 30,
}

const BOXES_2026: Boxes = { ...BOXES_2025, autopilot: 11, airMode: 24, crashFlip: 31 }

const AIR_MODE_FEATURE = 1 << 22

/** failsafePhase_e */
const FAILSAFE_IDLE = 0
const FAILSAFE_RECOVERED = 5

const versionOf = (settings: Map<string, string>) =>
  Number(settings.get('Firmware revision')?.match(/\d+/)?.[0])

function boxesOf(version: number) {
  if (version >= 2026) {
    return BOXES_2026
  }

  return version >= 2025 ? BOXES_2025 : BOXES_4
}

export function readStates({ slow, sessions }: Blackbox) {
  const flags = seriesOf(slow, 'flightModeFlags')
  const failsafePhase = seriesOf(slow, 'failsafePhase')
  const boxes = boxesOf(versionOf(sessions[0].settings))
  const findSession = sessionFinder({ sessions })

  return (time: number) => {
    const bits = valueAt(flags, time, 0)
    const phase = valueAt(failsafePhase, time, FAILSAFE_IDLE)
    const features = Number(sessions[findSession(time)].settings.get('features'))
    const isOn = (box: keyof Boxes) => ((bits >>> (boxes[box] ?? 0)) & 1) === 1 && box in boxes

    return {
      isOn,
      isFailsafe: phase !== FAILSAFE_IDLE && phase !== FAILSAFE_RECOVERED,
      isAirModeOn: isOn('airMode') || (features & AIR_MODE_FEATURE) !== 0,
    }
  }
}

export type States = ReturnType<ReturnType<typeof readStates>>

/** osdElementFlymode() of osd_elements.c */
export function modeName({ isOn, isFailsafe, isAirModeOn }: States) {
  const names: [isShown: boolean, name: string][] = [
    [isFailsafe, '!FS!'],
    [isOn('rescue'), 'RESC'],
    [isOn('headFree'), 'HEAD'],
    [isOn('passthrough'), 'PASS'],
    [isOn('positionHold'), 'POSH'],
    [isOn('altitudeHold'), 'ALTH'],
    [isOn('chirp'), 'CHIR'],
    [isOn('angle'), 'ANGL'],
    [isOn('horizon'), 'HOR '],
    [isAirModeOn, 'AIR '],
  ]

  return names.find(([isShown]) => isShown)?.[1] ?? 'ACRO'
}

export const MODE_KINDS: ModeKinds = {
  manual: ['ACRO', 'AIR', 'PASS'],
  assisted: ['ANGL', 'HOR', 'HEAD'],
  altitude: ['ALTH'],
  position: ['POSH'],
  return: ['RESC', '!FS!'],
  tuning: ['CHIR'],
}
