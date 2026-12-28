/** The bits of the flags in the log. */

/** flightModeFlags_e */
export const MODE = {
  angle: 0,
  horizon: 1,
  altitudeHold: 3,
  return: 4,
  positionHold: 5,
  headFree: 6,
  launch: 7,
  manual: 8,
  failsafe: 9,
  waypoints: 11,
  courseHold: 12,
  turtle: 15,
  soaring: 16,
  angleHold: 17,
  autoLanding: 18,
  sendTo: 19,
}

/** stateFlags_t */
export const STATE = {
  hasHome: 0,
  hasFix: 1,
  isCompassCalibrated: 8,
  hasEstimatedFix: 10,
  hasEscSensor: 16,
  isAirplane: 17,
  isMultirotor: 18,
  isLanded: 26,
}

/** The switches of boxId_e. */
export const BOX = {
  angle: 1,
  horizon: 2,
  headFree: 5,
  return: 8,
  manual: 10,
  failsafe: 18,
  waypoints: 19,
  autoTrim: 27,
  autoTune: 28,
}

/** The switches after the first 32. */
export const BOX2 = {
  layout1: 0,
  layout2: 1,
  layout3: 2,
  turtle: 11,
  autoLevel: 13,
  soaring: 15,
  angleHold: 23,
}

export const hasBit = (flags: number, bit: number) => ((flags >>> bit) & 1) === 1
