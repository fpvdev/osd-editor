export interface Scenario {
  params: Record<string, number>
  sensors: Record<string, number | string>
  isBlinkHidden: boolean
}

/** Small seeded generator, so that the reference changes only together with the firmware. */
function createRandom(seed: number) {
  let state = seed

  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)

    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)

    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32
  }
}

const MESSAGES = [
  'PreArm: GPS 1: Bad fix',
  'Reached waypoint #4',
  'Battery 1 is low 14.02V used 1180 mAh, land soon',
]

const CALLSIGNS = ['FPVDEV', 'Pilot 3.5 inch long range explorer build']
const MODES = ['ACRO', 'FBWA', 'RTL']

/** A frame with all elements at random places and random readings, some of them missing. */
export function createScenario(seed: number, elements: string[]): Scenario {
  const random = createRandom(seed)
  const real = (low: number, high: number) => Number((low + random() * (high - low)).toPrecision(6))
  const whole = (low: number, high: number) => Math.floor(low + random() * (high - low + 1))
  const pick = <T>(items: T[]) => items[whole(0, items.length - 1)]
  const flag = (chance = 0.85) => (random() < chance ? 1 : 0)
  /** Mostly small, sometimes large, so that every rounding is used. */
  const wide = (...limits: number[]) => real(0, pick(limits))

  const params: Record<string, number> = {
    OSD_UNITS: whole(0, 3),
    OSD_OPTIONS: whole(0, 255),
    OSD_W_NSAT: whole(4, 20),
    OSD_W_RSSI: pick([30, 60, -70]),
    OSD_W_TERR: pick([-1, 50]),
    OSD_W_BATVOLT: real(10, 16),
    OSD_W_AVGCELLV: real(3.3, 3.8),
    OSD_W_RESTVOLT: real(10, 16),
    OSD_W_ACRVOLT: real(3.3, 3.8),
    OSD_W_LQ: whole(0, 100),
    OSD_W_SNR: whole(-10, 10),
    OSD_W_STALL: pick([-1, 10]),
    OSD_CELL_COUNT: whole(-1, 6),
    OSD_SB_H_OFS: whole(-2, 8),
    OSD_SB_V_EXT: whole(0, 4),
    MSP_OPTIONS: pick([0, 4, 8, 12]),
  }

  for (const id of elements) {
    params[`OSD1_${id}_EN`] = 1
    params[`OSD1_${id}_X`] = whole(0, 59)
    params[`OSD1_${id}_Y`] = whole(0, 21)
  }

  const speed = () => wide(1.5, 12, 60)

  return {
    params,
    isBlinkHidden: random() < 0.3,
    sensors: {
      roll: real(-Math.PI, Math.PI) * pick([1, 1, 0.1, 0.002]),
      pitch: real(-1.5, 1.5) * pick([1, 0.2, 0.002]),
      yaw: real(-Math.PI, Math.PI),
      altitude: real(-40, pick([20, 200, 4000])),
      hasVelocity: flag(),
      velocityNorth: speed() * pick([1, -1]),
      velocityEast: speed() * pick([1, -1]),
      velocityDown: real(-1, 1) * pick([2, 5, 25]),
      climbRate: real(-6, 6),
      hasHome: flag(),
      homeDistance: wide(3, 30, 3000, 40000, 2000000),
      homeBearing: whole(0, 35999),
      hasAirspeed: flag(),
      airspeed: speed(),
      hasAirspeed1: flag(),
      airspeed1: speed(),
      hasAirspeed2: flag(),
      airspeed2: speed(),
      canStall: flag(),
      stallAirspeed: real(5, 30),
      windNorth: real(-15, 15) * pick([1, 0.05]),
      windEast: real(-15, 15) * pick([1, 0.05]),
      windDown: real(-1, 1),
      voltage: real(6, 26),
      voltage2: real(0, 60),
      restingVoltage: real(9, 26),
      averageCurrent: wide(9, 120),
      maxBatteryVoltage: real(0, 26),
      hasPercent: flag(),
      percent: whole(0, 100),
      hasCurrent: flag(),
      current: wide(0.5, 11, 140),
      current2: wide(0.5, 11, 140),
      hasConsumed: flag(),
      consumed: wide(900, 9999, 45000),
      consumed2: wide(900, 9999, 45000),
      rssi: real(0, 1),
      linkQuality: whole(-1, 100),
      satellites: whole(0, 32),
      gpsStatus: whole(0, 3),
      hdop: whole(40, 9999),
      latitude: whole(-900000000, 900000000),
      longitude: whole(-1800000000, 1800000000),
      waypointNumber: whole(0, 120),
      waypointDistance: wide(3, 30, 3000, 40000),
      waypointBearing: whole(-18000, 18000),
      crosstrack: real(-1, 1) * pick([1, 30, 3000]),
      flightTime: whole(0, 9000),
      throttle: whole(-100, 100),
      hasRpm: flag(),
      rpm: wide(900, 30000),
      hasEsc: flag(),
      escTemperature: whole(-2000, 12000),
      escRpm: wide(9999, 99999, 200000),
      escCurrent: wide(9, 200),
      maxSpeed: speed(),
      maxCurrent: wide(9, 200),
      maxAltitude: wide(90, 9000),
      maxDistance: wide(90, 9000, 90000),
      distance: wide(90, 9000, 90000),
      temperature: real(-30, 60),
      temperature2: real(-30, 60),
      airspeedTemperature: real(-30, 60),
      hasClock: flag(),
      hour: whole(0, 23),
      minute: whole(0, 59),
      vtxPower: pick([25, 200, 1200, 4000]),
      isVtxInPit: flag(0.2),
      isVtxReady: flag(),
      hasTerrain: flag(),
      terrainAltitude: real(-10, 400),
      isFenceEnabled: flag(),
      isFenceBreached: flag(0.3),
      hasRangefinder: flag(),
      rangefinder: wide(0.9, 9, 60),
      hasFlap: flag(),
      flap: pick([0, 0.8, 99.2, 100, real(0, 100)]),
      isArmed: flag(),
      mode: pick(MODES),
      message: pick(MESSAGES),
      messageAge: whole(0, 11000),
      callsign: pick(CALLSIGNS),
      radioPower: pick([-1, 25, 250, 1000, 2000]),
      radioRssi: whole(-1, 120),
      radioSnr: pick([-128, whole(-20, 14)]),
      radioAntenna: whole(-1, 1),
      radioQuality: whole(-1, 100),
      radioMode: whole(0, 20),
    },
  }
}
