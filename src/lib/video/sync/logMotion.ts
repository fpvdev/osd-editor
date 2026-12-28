import type { FlightLog } from '../../log/flightLog'

import { PER_SECOND, type LogMotion } from './findStart'

/** Seconds between the angles that a speed is counted from. */
const SPEED_SPAN = 0.1
const TURN = 2 * Math.PI
/** Cameras of quadcopters look up. In radians. */
const TILTS = [0, 10, 20, 30, 40, 50].map((degrees) => (degrees * Math.PI) / 180)
/** Seconds around a moment for which the gyroscope is averaged, as the video has fewer frames. */
const AROUND = [-0.012, -0.006, 0, 0.006, 0.012]

/** Reads how the camera rolls by the log: once for every angle that it can have. */
export function readMotions({ start, end, rollAt, gyro }: FlightLog): LogMotion[] {
  const length = Math.ceil((end - start) * PER_SECOND)

  const measure = (speedAt: (time: number) => number) =>
    Float32Array.from({ length }, (_, i) => speedAt(start + i / PER_SECOND))

  if (!gyro) {
    const speeds = measure((time) => {
      const change = rollAt(time + SPEED_SPAN / 2) - rollAt(time - SPEED_SPAN / 2)

      return (change - TURN * Math.round(change / TURN)) / SPEED_SPAN
    })

    return [{ start, speeds }]
  }

  const smooth = (speedAt: (time: number) => number) =>
    measure((time) => AROUND.reduce((sum, shift) => sum + speedAt(time + shift), 0) / AROUND.length)

  const roll = smooth(gyro.rollAt)
  const yaw = smooth(gyro.yawAt)

  return TILTS.map((tilt) => ({
    start,
    speeds: roll.map((speed, i) => speed * Math.cos(tilt) + yaw[i] * Math.sin(tilt)),
  }))
}
