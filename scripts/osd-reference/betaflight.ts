import type { ElementId } from '../../src/lib/betaflight/elements.ts'
import type { MapPoint, Readings } from '../../src/lib/betaflight/readings.ts'
import type { Settings, Timer } from '../../src/lib/betaflight/settings.ts'

import { createRandom } from './random.ts'

export interface Scenario {
  settings: Settings
  readings: Omit<Readings, 'date'> & { date: string }
  /** How many looks there are to choose from is up to the element, the others look like the first. */
  type: number
}

/** Its arrow is a random character in Betaflight. */
const NOT_COMPARED: ElementId[] = ['UP_DOWN_REFERENCE']

export const isCompared = (id: ElementId) => !NOT_COMPARED.includes(id)

const FIRST_CELL_VOLTAGE = 280
const WARNINGS = { ok: null, warning: 'LOW BATTERY', critical: ' LAND NOW' }

const SINGLE_ANTENNA_SCENARIOS = 3

/** Betaflight remembers the second antenna, so the frames without it come first. */
function antennaOf(seed: number, antenna: number) {
  if (seed <= SINGLE_ANTENNA_SCENARIOS) {
    return null
  }

  return seed === SINGLE_ANTENNA_SCENARIOS + 1 ? 1 : antenna
}

/** Random settings and readings, some of them missing. */
export function createScenario(seed: number): Scenario {
  const { real, whole, pick, flag, wide, localDate } = createRandom(seed)
  const isOn = (chance?: number) => flag(chance) === 1
  const upTo = (...limits: number[]) => Math.floor(wide(...limits))
  const signed = (...limits: number[]) => upTo(...limits) * pick([1, -1])
  const cellVoltage = whole(FIRST_CELL_VOLTAGE, 440)
  const battery = pick(['ok', 'ok', 'warning', 'critical'] as const)
  const text = WARNINGS[battery]
  const hasFix = isOn()
  const waypointCount = whole(1, 20)
  const stick = () => real(-1.1, 1.1)
  const name = () => pick(['', 'Freestyle'.slice(0, whole(1, 8))])
  const range = pick([50, 400, 3000, 30000])
  const point = (scale: number): MapPoint => [
    whole(-range, range) * scale,
    whole(-range, range) * scale,
  ]

  const timer = (): Timer => ({
    source: pick(['on', 'armed-total', 'armed-last', 'on-or-armed', 'launch']),
    precision: pick(['seconds', 'hundredths', 'tenths']),
    alarm: pick([0, 5, 10]),
  })

  /** Seconds, in the middle of a hundredth. */
  const seconds = () => whole(0, 400000) / 100 + 0.005

  return {
    type: whole(1, 4),
    settings: {
      units: pick(['imperial', 'metric', 'british']),
      altitudeAlarm: pick([100, 1000]),
      capacityAlarm: pick([0, 1500, 2200]),
      distanceAlarm: pick([0, 500]),
      linkQualityAlarm: 80,
      rssiAlarm: 20,
      rssiDbmAlarm: -60,
      escTemperatureAlarm: pick([0, 80]),
      timers: [timer(), timer()],
      batteryCapacity: pick([0, 1500, 6000]),
      minCellVoltage: pick([330, 280]),
      maxCellVoltage: pick([430, 420]),
      maxHorizonPitch: pick([20, 45]),
      maxHorizonRoll: pick([40, 90]),
      isHorizonInverted: isOn(0.2),
      radioMode: pick([1, 2, 3, 4]),
      cameraFrame: { width: whole(2, 30), height: whole(2, 16) },
      hasPdop: isOn(0.4),
      auxiliarySymbol: whole(65, 90),
      shownChannels: Array.from({ length: 4 }, () => whole(-1, 5)),
      profile: whole(1, 3),
      profileNames: { osd: name(), pid: name(), rate: name(), battery: name() },
    },
    readings: {
      roll: pick([whole(-1800, 1800), whole(-400, 400), 0]),
      pitch: pick([whole(-900, 900), whole(-250, 250), whole(-9, 9)]),
      yaw: whole(0, 3599),
      gForce: wide(1, 12),
      altitude: signed(900, 20000, 900000),
      altitudeAboveSea: signed(900, 20000, 900000),
      verticalSpeed: signed(90, 900, 9000),
      hasAltitude: hasFix || isOn(),
      groundSpeed: upTo(200, 3000, 9000),
      hasAirspeed: isOn(),
      airspeed: upTo(200, 3000, 9000),
      hasFix,
      hadFix: hasFix || isOn(),
      hasHome: isOn(),
      satellites: whole(0, 32),
      pdop: whole(50, 1200),
      latitude: signed(9, 900000000),
      longitude: signed(9, 1800000000),
      homeDistance: pick([0, upTo(900, 9000, 60000)]),
      homeDirection: whole(0, 3599),
      flownDistance: upTo(90000, 900000, 90000000),
      battery,
      voltage: cellVoltage * pick([1, 4, 6]),
      cellVoltage,
      current: signed(90, 900, 20000),
      consumed: upTo(90, 1500, 9000, 12000),
      wattHours: wide(1, 90, 1200),
      rssi: whole(0, 100),
      rssiDbm: whole(-130, 0),
      antenna: antennaOf(seed, whole(0, 1)),
      signalToNoise: whole(-20, 14),
      linkQuality: whole(0, 300),
      radioMode: whole(0, 20),
      radioPower: pick([0, 25, 250, 500, 1000, 2000]),
      throttle: whole(0, 100),
      sticks: { roll: stick(), pitch: stick(), yaw: stick(), throttle: stick() },
      auxiliary: whole(0, 1000),
      motors: Array.from({ length: 4 }, () => real(0, 1)),
      motorSpeeds: Array.from({ length: 4 }, () => whole(200, 120000)),
      escTemperature: whole(0, 130),
      coreTemperature: whole(-20, 110),
      isArmed: isOn(),
      isReady: isOn(),
      isAntiGravityActive: isOn(),
      isPositionHoldReady: isOn(),
      isUpsideDownOnGround: isOn(0.3),
      mode: pick(['ACRO', 'AIR ', 'ANGL']),
      warning: text && battery !== 'ok' ? { text, severity: battery } : null,
      onTime: seconds(),
      flightTime: seconds(),
      armedTime: seconds(),
      launchTime: seconds(),
      date: localDate(),
      lapTimes: { current: upTo(90000), previous: upTo(90000), bestThree: upTo(270000) },
      logNumber: pick([null, whole(0, 999)]),
      flightCount: upTo(90, 9000),
      craftName: pick(['', 'Explorer 7']),
      pilotName: pick(['', 'pilot']),
      vtx: { band: pick(['R', 'F']), channel: String(whole(1, 8)), power: pick(['1', '25']) },
      adjustment: pick([null, { name: 'ROLL P', value: whole(0, 200) }]),
      lidarDistance: whole(-1, 900),
      map: {
        aircraft: point(100),
        waypoints: Array.from({ length: whole(0, 10) }, () => point(100)),
        trail: Array.from({ length: whole(0, 8) }, () => point(1)),
        hiddenWaypoint: null,
        isScaleShown: true,
      },
      waypoint: isOn()
        ? {
            number: whole(1, waypointCount),
            count: waypointCount,
            latitude: signed(900000000),
            longitude: signed(1800000000),
            altitude: signed(900, 90000),
            distance: upTo(900, 9000, 60000),
            direction: whole(0, 3599),
            seconds: pick([0, whole(1, 3000)]),
          }
        : null,
    },
  }
}
