import { createSteady } from './steady'

/** The horizon is seen over the real one, so it has to be closer to the truth than the compass. */
const HORIZON_SLACK = Math.PI / 180
const COMPASS_SLACK = 3 * HORIZON_SLACK

const TURN = 2 * Math.PI

/** Radians by the time of the log. */
export interface Attitude {
  rollAt: (time: number) => number
  pitchAt: (time: number) => number
  yawAt: (time: number) => number
}

/** The attitude without small turns. The angles go on over the full turn. */
export function steadyAttitude({ rollAt, pitchAt, yawAt }: Attitude, start: number, end: number) {
  const steady = (valueAt: (time: number) => number, slack: number, turn?: number) =>
    createSteady({ valueAt, start, end, slack, turn })

  return {
    rollAt: steady(rollAt, HORIZON_SLACK, TURN),
    pitchAt: steady(pitchAt, HORIZON_SLACK, TURN),
    yawAt: steady(yawAt, COMPASS_SLACK, TURN),
  }
}
