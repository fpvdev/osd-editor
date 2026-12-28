import type { Series } from './series'

export type Vehicle = 'plane' | 'copter' | 'rover' | 'sub'

/** The names of flight modes on the OSD, from name4() of the vehicles. */
const MODES: Record<Vehicle, Record<number, string>> = {
  plane: {
    0: 'MANU',
    1: 'CIRC',
    2: 'STAB',
    3: 'TRAN',
    4: 'ACRO',
    5: 'FBWA',
    6: 'FBWB',
    7: 'CRUS',
    8: 'ATUN',
    10: 'AUTO',
    11: 'RTL ',
    12: 'LOIT',
    13: 'TKOF',
    14: 'AVOI',
    15: 'GUID',
    16: 'INIT',
    17: 'QSTB',
    18: 'QHOV',
    19: 'QLOT',
    20: 'QLND',
    21: 'QRTL',
    22: 'QATN',
    23: 'QACO',
    24: 'THML',
    25: 'L2QL',
    26: 'ALND',
  },
  copter: {
    0: 'STAB',
    1: 'ACRO',
    2: 'ALTH',
    3: 'AUTO',
    4: 'GUID',
    5: 'LOIT',
    6: 'RTL ',
    7: 'CIRC',
    9: 'LAND',
    11: 'DRIF',
    13: 'SPRT',
    14: 'FLIP',
    15: 'ATUN',
    16: 'PHLD',
    17: 'BRAK',
    18: 'THRW',
    19: 'AVOI',
    20: 'GNGP',
    21: 'SRTL',
    22: 'FHLD',
    23: 'FOLL',
    24: 'ZIGZ',
    25: 'SYSI',
    26: 'AROT',
    27: 'ARTL',
    28: 'TRTL',
  },
  rover: {
    0: 'MANU',
    1: 'ACRO',
    3: 'STER',
    4: 'HOLD',
    5: 'LOIT',
    6: 'FOLL',
    7: 'SMPL',
    8: 'DOCK',
    9: 'CIRC',
    10: 'AUTO',
    11: 'RTL',
    12: 'SRTL',
    15: 'GUID',
    16: 'INIT',
  },
  sub: {
    0: 'STAB',
    1: 'ACRO',
    2: 'ALTH',
    3: 'AUTO',
    4: 'GUID',
    7: 'CIRC',
    9: 'SURF',
    16: 'POSH',
    19: 'MANU',
    20: 'DETE',
    21: 'STRK',
  },
}

export const MANUAL = 0

export const modeName = (vehicle: Vehicle, mode: number) => MODES[vehicle][mode] ?? '----'

const VEHICLES: [pattern: RegExp, vehicle: Vehicle][] = [
  [/ArduPlane/i, 'plane'],
  [/ArduRover|Rover/i, 'rover'],
  [/ArduSub/i, 'sub'],
]

/** Tells the vehicle from the name of its firmware. */
export const vehicleOf = (firmware: string): Vehicle =>
  VEHICLES.find(([pattern]) => pattern.test(firmware))?.[1] ?? 'copter'

/** What a mode does, whichever vehicle has it. */
export type ModeKind =
  | 'manual'
  | 'assisted'
  | 'altitude'
  | 'position'
  | 'cruise'
  | 'mission'
  | 'return'
  | 'landing'
  | 'tuning'
  | 'other'

const KINDS: Partial<Record<ModeKind, string[]>> = {
  manual: ['MANU', 'ACRO', 'QACO', 'FLIP', 'TRTL', 'SPRT', 'DRIF'],
  assisted: ['STAB', 'FBWA', 'TRAN', 'QSTB', 'STER', 'SMPL'],
  altitude: ['ALTH', 'FBWB', 'QHOV', 'FHLD', 'THML', 'STRK'],
  position: ['LOIT', 'CIRC', 'QLOT', 'PHLD', 'POSH', 'BRAK', 'HOLD'],
  cruise: ['CRUS'],
  mission: ['AUTO', 'GUID', 'GNGP', 'FOLL', 'ZIGZ'],
  return: ['RTL', 'QRTL', 'SRTL', 'ARTL'],
  landing: ['TKOF', 'THRW', 'LAND', 'QLND', 'ALND', 'L2QL', 'AROT', 'DOCK', 'SURF'],
  tuning: ['ATUN', 'QATN', 'SYSI'],
}

const KIND_OF = new Map(
  Object.entries(KINDS).flatMap(([kind, names]) =>
    names.map((name) => [name, kind as ModeKind] as const),
  ),
)

export interface ModeSpan {
  name: string
  kind: ModeKind
  from: number
  to: number
}

/** Tells which modes follow each other. A mode is also logged when it stays the same. */
export function modeSpans(vehicle: Vehicle, { times, values }: Series, start: number, end: number) {
  const changes = values.flatMap((mode, i) =>
    mode === values[i - 1] ? [] : [{ name: modeName(vehicle, mode).trim(), time: times[i] }],
  )

  return changes.map(({ name, time }, i): ModeSpan => ({
    name,
    kind: KIND_OF.get(name) ?? 'other',
    from: i === 0 ? start : time,
    to: changes[i + 1]?.time ?? end,
  }))
}
