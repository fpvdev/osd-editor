import { ELEMENT_IDS, type ElementId } from '../../src/lib/inav/elements.ts'
import type { Readings } from '../../src/lib/inav/readings.ts'
import type { Settings, SidebarScroll } from '../../src/lib/inav/settings.ts'

import { createRandom } from './random.ts'

export interface Scenario {
  grid: { columns: number; rows: number }
  settings: Settings
  readings: Omit<Readings, 'date' | 'efficiency' | 'shownThrottle'> & { date: string }
  /** Elements that depend on each other. */
  together: { id: ElementId; x: number; y: number }[]
}

/** Drawn around other elements, so they are compared together. */
const AROUND: ElementId[] = [
  ...(['MAP_NORTH', 'MAP_TAKEOFF', 'RADAR', 'MAP_SCALE', 'MAP_REFERENCE'] as const),
  ...(['HORIZON_SIDEBARS', 'CROSSHAIRS', 'ARTIFICIAL_HORIZON'] as const),
]

/** Texts of the navigation, which the preview has only samples of. */
const NOT_DRAWN = /^(FLYMODE|MESSAGES|MISSION|VERSION|MULTI_FUNCTION)$/

/** With several aircraft around, the one that is shown depends on the frames before. */
export const comparedElements = ({ readings }: Scenario) =>
  ELEMENT_IDS.filter(
    (id) =>
      !AROUND.includes(id) &&
      !NOT_DRAWN.test(id) &&
      (id !== 'FORMATION_FLIGHT' || readings.peers.length < 2),
  )

const placeTogether = (map: ElementId) => [
  { id: 'ALTITUDE' as const, x: 30, y: 9 },
  { id: 'GPS_SPEED' as const, x: 20, y: 11 },
  { id: 'HOME_DIST' as const, x: 36, y: 6 },
  { id: 'GPS_LAT' as const, x: 4, y: 14 },
  { id: map, x: 0, y: 0 },
  { id: 'MAP_SCALE' as const, x: 2, y: 17 },
  { id: 'MAP_REFERENCE' as const, x: 1, y: 1 },
  { id: 'HORIZON_SIDEBARS' as const, x: 0, y: 0 },
  { id: 'CROSSHAIRS' as const, x: 0, y: 0 },
  { id: 'ARTIFICIAL_HORIZON' as const, x: 0, y: 0 },
]

const SCROLLS: SidebarScroll[] = ['none', 'altitude', 'speed', 'home-distance']

/** The types of icons need values that are not random. */
function customPart(whole: (min: number, max: number) => number) {
  const type = whole(0, 28)

  return { type, value: type === 2 ? whole(33, 255) : whole(0, 7) }
}

/** Random settings and readings, some of them missing. */
export function createScenario(seed: number): Scenario {
  const { whole, pick, flag, wide, localDate } = createRandom(seed)
  const isOn = (chance?: number) => flag(chance) === 1
  const upTo = (...limits: number[]) => Math.floor(wide(...limits))
  const signed = (...limits: number[]) => upTo(...limits) * pick([1, -1])
  const cellVoltage = whole(280, 440)
  const time = whole(5000, 2000000)
  const verticalSpeed = signed(90, 900, 9000)
  const groundSpeed = upTo(200, 3000, 9000)
  const isSinking = verticalSpeed < 0
  // The glide time below zero is undefined in C.
  const altitude = isSinking
    ? upTo(900, 20000, 900000) % (-verticalSpeed * 6000)
    : signed(900, 20000, 900000)
  // INAV numbers the first two wrongly until the mission moves on.
  const firstWaypoint = whole(3, 30)

  const place = () => ({
    distance: upTo(90, 900, 9000, 30000),
    altitude: signed(90, 900, 1500),
    direction: whole(0, 359),
  })

  return {
    grid: pick([
      { columns: 53, rows: 20 },
      { columns: 30, rows: 16 },
    ]),
    together: placeTogether(pick(['MAP_NORTH', 'MAP_TAKEOFF', 'RADAR'])),
    settings: {
      units: pick(['imperial', 'metric', 'metric-mph', 'uk', 'aviation']),
      symbols: pick(['inav', 'dji', 'betaflight']),
      hasMissingMarks: true,
      rssiAlarm: 20,
      timeAlarm: pick([0, 10]),
      altitudeAlarm: pick([0, 100]),
      negativeAltitudeAlarm: pick([0, 5]),
      distanceAlarm: pick([0, 1000]),
      currentAlarm: pick([0, 20]),
      gForceAlarm: 5,
      minAxisGForce: pick([-5, 0]),
      maxAxisGForce: pick([5, 2]),
      minAirspeed: pick([0, 500]),
      maxAirspeed: pick([0, 2500]),
      linkQualityAlarm: 70,
      signalToNoiseAlarm: 4,
      rssiDbmAlarm: pick([0, -90]),
      temperature: { min: -200, max: 600 },
      barometerTemperature: { min: -200, max: 600 },
      escTemperature: { min: pick([-200, 200]), max: 900 },
      crosshair: whole(1, 8),
      linkQualityFormat: pick([1, 2, 3]),
      voltageDecimals: pick([1, 2]),
      altitudeDigits: whole(3, 5),
      distanceDigits: whole(3, 5),
      coordinateDigits: whole(8, 11),
      consumptionDigits: whole(4, 6),
      rpmDigits: whole(3, 6),
      plusCodeDigits: whole(10, 13),
      plusCodeStart: pick([0, 2, 4, 6]),
      batteryCapacity: pick([0, 1500, 6000]),
      minReturnDistance: 5,
      isWindInMetersPerSecond: isOn(0.5),
      hasHomingArrows: isOn(0.5),
      hasHomePoint: isOn(0.5),
      hudPeers: whole(0, 4),
      hudWaypoints: whole(0, 3),
      hudPeerMin: pick([3, 30]),
      hudPeerMax: pick([4000, 9990]),
      hudMarginX: whole(0, 4),
      hudMarginY: whole(1, 3),
      planeWarning: pick([20000, 5000]),
      planeAlert: 3000,
      hasPlaneDetails: isOn(0.5),
      cameraWidth: whole(60, 150),
      cameraHeight: whole(30, 120),
      cameraTilt: pick([0, whole(-40, 80)]),
      maxHorizonPitch: pick([20, 45]),
      horizonOffset: whole(-2, 2),
      isRollReversed: isOn(0.3),
      isTiltCompensated: isOn(0.3),
      leftSidebar: pick(SCROLLS),
      rightSidebar: pick(SCROLLS),
      hasSidebarArrows: isOn(0.5),
      sidebarHeight: whole(0, 5),
      sidebarOffset: pick([0, whole(-3, 30)]),
      switchNames: ['FLAP', 'GEAR', 'CAM', 'LIGT'],
      hasSwitchesFirst: isOn(0.5),
      hasPanDegrees: isOn(0.5),
      currentLimit: pick([0, 300]),
      powerLimit: pick([0, 5000]),
      temperatureSensors: Array.from({ length: 8 }, () => ({
        symbol: pick([0, whole(1, 6)]),
        label: pick(['', 'MOT', 'CELL']),
        min: -200,
        max: 600,
      })),
      isTemperatureAlignedRight: isOn(0.5),
      customElements: Array.from({ length: 8 }, () => ({
        parts: Array.from({ length: 3 }, () => customPart(whole)),
        visibility: { type: whole(0, 2), value: whole(0, 7) },
        text: pick(['', 'Trim', 'Gear up']),
      })),
    },
    readings: {
      time,
      roll: pick([whole(-1800, 1800), whole(-400, 400), 0]),
      pitch: pick([whole(-900, 900), whole(-250, 250), whole(-9, 9)]),
      yaw: whole(0, 3599),
      course: whole(0, 3599) * 10,
      hasHeading: isOn(),
      isAirplane: isOn(0.5),
      altitude,
      altitudeAboveSea: signed(900, 20000, 900000),
      verticalSpeed,
      groundSpeed,
      maxGroundSpeed: upTo(200, 3000, 9000),
      minGroundSpeed: whole(0, 20) * 100,
      hasAirspeed: isOn(),
      airspeed: upTo(200, 3000, 9000),
      maxAirspeed: upTo(200, 3000, 9000),
      max3dSpeed: upTo(200, 3000, 9000),
      rangefinder: whole(-1, 900),
      gForce: upTo(100, 1200),
      gForceAxes: [signed(100, 1200), signed(100, 1200), signed(100, 1200)],
      hasFix: isOn(),
      hasHome: isOn(),
      satellites: whole(0, 32),
      hdop: whole(50, 1200),
      latitude: signed(9, 900000000),
      longitude: signed(9, 1800000000),
      homeDistance: pick([0, upTo(90, 900, 9000, 60000)]),
      homeDirection: whole(0, 359),
      takeoffHeading: whole(0, 359),
      travelled: upTo(90000, 900000, 90000000),
      totalDistance: upTo(9000, 900000),
      battery: pick(['ok', 'ok', 'warning', 'critical']),
      isBatteryFullAtStart: isOn(),
      voltage: cellVoltage * pick([1, 4, 6]),
      restingVoltage: cellVoltage * 4 + 40,
      cellVoltage,
      restingCellVoltage: cellVoltage + 10,
      current: signed(90, 900, 20000),
      consumed: upTo(90, 1500, 9000, 12000),
      remaining: upTo(90, 1500, 9000, 12000),
      consumedEnergy: upTo(900, 90000, 120000),
      percent: whole(0, 100),
      milliohms: whole(0, 200),
      rssi: whole(0, 100),
      rssiDbm: whole(-130, 0),
      antenna: whole(0, 1),
      signalToNoise: whole(-20, 14),
      linkQuality: whole(0, 100),
      downlinkQuality: whole(0, 100),
      radioRate: whole(0, 2),
      radioBand: pick(['', '2G4', '900']),
      radioMode: pick(['', '50HZ', '150HZ']),
      radioPower: pick([0, 25, 250, 500, 1000, 2000]),
      downlinkPower: pick([0, 25, 100]),
      throttle: whole(0, 100),
      isThrottleAutomatic: isOn(0.5),
      escRpm: pick([0, whole(1, 999), whole(1000, 120000)]),
      escTemperature: whole(0, 130) * 10,
      imuTemperature: whole(-300, 900),
      barometerTemperature: whole(-300, 900),
      isArmed: isOn(),
      mode: '',
      message: null,
      mission: '',
      onTime: Math.floor(time / 1000),
      flightTime: whole(0, 9000),
      remainingFlightTime: pick([0, whole(1, 9000)]),
      glideTime: isSinking ? Math.floor(altitude / -verticalSpeed) : 0,
      remainingDistance: pick([0, upTo(900, 9000, 60000)]),
      glideslope: isSinking ? groundSpeed / -verticalSpeed : null,
      date: localDate(),
      courseHold: isOn(0.7)
        ? { error: whole(-180, 180), adjustment: pick([0, whole(-180, 180)]) }
        : null,
      crossTrack: isOn(0.7) ? upTo(900, 90000, 900000) : null,
      isAltitudeAdjusted: isOn(0.5),
      hasWind: isOn(),
      wind: { speed: upTo(200, 3000), direction: whole(0, 359), vertical: signed(200, 3000) },
      vtx: { band: pick(['R', 'F']), channel: String(whole(1, 8)), power: pick(['1', '3']) },
      switches: Array.from({ length: 4 }, () => whole(1000, 2000)),
      panOffset: whole(-10, 10) * 9,
      profile: whole(1, 3),
      logNumber: whole(0, 99999),
      craftName: pick(['', 'Explorer 7']),
      pilotName: pick(['', 'pilot']),
      planes: whole(0, 9),
      plane: isOn()
        ? {
            distance: upTo(90000, 900000, 3000000),
            verticalDistance: signed(90000, 900000),
            direction: whole(0, 359),
            heading: whole(0, 359),
            speed: upTo(3000, 20000),
            kind: 'LIGHT',
          }
        : null,
      peers: Array.from({ length: whole(0, 4) }, () => ({
        ...place(),
        heading: whole(0, 359),
        signal: whole(0, 4),
      })),
      waypoints: Array.from({ length: whole(0, 3) }, (_, i) => ({
        number: firstWaypoint + i,
        ...place(),
      })),
      fence: isOn()
        ? {
            distance: upTo(9000, 900000),
            verticalDistance: signed(9000, 90000),
            direction: whole(0, 359),
          }
        : null,
      temperatures: Array.from({ length: 8 }, () => whole(-300, 900)),
      burstTime: whole(0, 30),
      variables: Array.from({ length: 8 }, () => signed(1, 90, 9000, 100000)),
      conditions: Array.from({ length: 8 }, () => signed(1, 90, 9000, 100000)),
    },
  }
}
