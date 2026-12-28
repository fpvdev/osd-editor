import type { Blackbox } from '../../blackbox/blackbox'
import type { GpsReader } from '../../blackbox/readers/gps'
import { gyroScaleOf } from '../../blackbox/readers/gyro'
import { sessionFinder } from '../../blackbox/sessions'
import type { Attitude } from '../../log/attitude'
import { smoothAngleAt, valueAt, type Series } from '../../log/series'

const RADIANS = Math.PI / 180
const TURN = 2 * Math.PI

/** Seconds from one kept attitude to the next. */
const KEPT_STEP = 0.02
/** A longer time without records is a break. */
const LONGEST_STEP = 0.1

/** How fast the accelerometer corrects the gyroscopes. It is the default of Betaflight. */
const CORRECTION = 0.25
/** The accelerometer shows where the ground is only while its load is close to 1 G. */
const LOAD_SLACK = 0.1

const QUATERNION_SCALE = 0x7fff

/** The course tells the heading from this speed, in centimeters per second. */
const HEADING_SPEED = 500
/** Seconds that the heading takes to follow the course. */
const HEADING_DELAY = 5

type Vector = [x: number, y: number, z: number]
type Quaternion = [w: number, x: number, y: number, z: number]

/** Where up is for the aircraft. Its axes point forward, to the left and up. */
const upOf = ([w, x, y, z]: Quaternion): Vector => [
  2 * (x * z - w * y),
  2 * (y * z + w * x),
  1 - 2 * (x * x + y * y),
]

/** imuUpdateEulerAngles() of imu.c. The yaw is clockwise, and the pitch is with the nose down. */
function anglesOf(attitude: Quaternion) {
  const [w, x, y, z] = attitude
  const up = upOf(attitude)

  return {
    roll: Math.atan2(up[1], up[2]),
    pitch: -Math.asin(Math.max(-1, Math.min(1, up[0]))),
    yaw: -Math.atan2(2 * (w * z + x * y), 1 - 2 * (y * y + z * z)),
  }
}

/** The attitude that a still aircraft has with this load. */
function levelWith([x, y, z]: Vector): Quaternion {
  const roll = Math.atan2(y, z) / 2
  const pitch = Math.atan2(-x, Math.hypot(y, z)) / 2

  return [
    Math.cos(roll) * Math.cos(pitch),
    Math.sin(roll) * Math.cos(pitch),
    Math.cos(roll) * Math.sin(pitch),
    -Math.sin(roll) * Math.sin(pitch),
  ]
}

function turnBy([w, x, y, z]: Quaternion, [rx, ry, rz]: Vector, seconds: number): Quaternion {
  const half = seconds / 2

  const turned: Quaternion = [
    w - (x * rx + y * ry + z * rz) * half,
    x + (w * rx + y * rz - z * ry) * half,
    y + (w * ry - x * rz + z * rx) * half,
    z + (w * rz + x * ry - y * rx) * half,
  ]

  const length = Math.hypot(...turned)

  return turned.map((part) => part / length) as Quaternion
}

/** Turns the rates towards what the accelerometer says. */
function correct(rates: Vector, load: Vector, attitude: Quaternion): Vector {
  const length = Math.hypot(...load)

  if (Math.abs(length - 1) > LOAD_SLACK) {
    return rates
  }

  const [ax, ay, az] = load.map((part) => part / length)
  const [ux, uy, uz] = upOf(attitude)

  return [
    rates[0] + CORRECTION * (ay * uz - az * uy),
    rates[1] + CORRECTION * (az * ux - ax * uz),
    rates[2] + CORRECTION * (ax * uy - ay * ux),
  ]
}

interface Angles {
  roll: Series
  pitch: Series
  yaw: Series
}

function createAngles() {
  const times: number[] = []

  const angles: Angles = {
    roll: { times, values: [] },
    pitch: { times, values: [] },
    yaw: { times, values: [] },
  }

  const add = (time: number, attitude: Quaternion) => {
    const { roll, pitch, yaw } = anglesOf(attitude)

    times.push(time)
    angles.roll.values.push(roll)
    angles.pitch.values.push(pitch)
    angles.yaw.values.push(yaw)
  }

  const isDue = (time: number) => time >= (times[times.length - 1] ?? -Infinity) + KEPT_STEP

  return { angles, add, isDue }
}

/** Newer versions write the attitude to the log. */
function readQuaternions({ main }: Blackbox): Angles | null {
  const [x, y, z] = [0, 1, 2].map((axis) => main.numbers[`imuQuaternion[${axis}]`])

  if (!x || !y || !z) {
    return null
  }

  const { angles, add, isDue } = createAngles()

  main.times.forEach((time, i) => {
    if (isDue(time)) {
      const vector = [x[i], y[i], z[i]].map((part) => part / QUATERNION_SCALE)
      const w = Math.sqrt(Math.max(0, 1 - vector.reduce((sum, part) => sum + part * part, 0)))

      add(time, [w, ...vector] as Quaternion)
    }
  })

  return angles
}

/** Finds the attitude the way the flight controller does: from the gyroscopes and the gravity. */
function estimate(log: Blackbox): Angles | null {
  const { main, sessions } = log
  const rates = [0, 1, 2].map((axis) => main.numbers[`gyroADC[${axis}]`])
  const loads = [0, 1, 2].map((axis) => main.numbers[`accSmooth[${axis}]`])

  if ([...rates, ...loads].some((column) => !column)) {
    return null
  }

  const findSession = sessionFinder(log)

  const scales = sessions.map((session) => ({
    rate: gyroScaleOf(session),
    load: 1 / (Number(session.settings.get('acc_1G')) || 1),
  }))

  const { angles, add, isDue } = createAngles()
  let attitude: Quaternion | null = null

  main.times.forEach((time, i) => {
    const seconds = time - (main.times[i - 1] ?? -Infinity)
    const scale = scales[findSession(time)]
    const load = loads.map((axis) => axis[i] * scale.load) as Vector

    if (!attitude || seconds > LONGEST_STEP) {
      attitude = levelWith(load)
    } else {
      const measured = rates.map((axis) => axis[i] * scale.rate) as Vector

      attitude = turnBy(attitude, correct(measured, load, attitude), seconds)
    }

    if (isDue(time)) {
      add(time, attitude)
    }
  })

  return angles
}

/** The gyroscopes do not know where north is, so the heading comes from the course over ground. */
function turnToCourse(yaw: Series, { gps }: Blackbox, { speedAt, courseAt }: GpsReader) {
  const corrections: Series = { times: [], values: [] }

  for (const time of gps.times.filter((time) => speedAt(time) >= HEADING_SPEED)) {
    const difference = (courseAt(time) / 10) * RADIANS - smoothAngleAt(yaw, time, TURN)
    const seconds = Math.min(1, time - (corrections.times.at(-1) ?? time))
    const before = corrections.values.at(-1) ?? difference

    corrections.times.push(time)
    corrections.values.push(before + (Math.sin(difference - before) * seconds) / HEADING_DELAY)
  }

  return corrections
}

/** Reads the attitude. Null when the log has nothing to find it from. */
export function readAttitude(log: Blackbox, gps: GpsReader) {
  const known = readQuaternions(log)
  const angles = known ?? estimate(log)

  if (!angles) {
    return null
  }

  const corrections = known ? null : turnToCourse(angles.yaw, log, gps)

  const attitude: Attitude = {
    rollAt: (time) => smoothAngleAt(angles.roll, time, TURN),
    pitchAt: (time) => smoothAngleAt(angles.pitch, time, TURN),
    yawAt: (time) =>
      smoothAngleAt(angles.yaw, time, TURN) + (corrections ? valueAt(corrections, time, 0) : 0),
  }

  return { attitude, hasHeading: !corrections || corrections.times.length > 0 }
}
