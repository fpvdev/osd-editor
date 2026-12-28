/** Where the pilot holds the sticks, from -1 to 1. Up and to the right is 1. */
export interface Sticks {
  roll: number
  pitch: number
  yaw: number
  throttle: number
}

/** What each stick does in a mode of the radio, first up and down and then to the sides. */
export const RADIO_MODES = {
  1: { left: ['pitch', 'yaw'], right: ['throttle', 'roll'] },
  2: { left: ['throttle', 'yaw'], right: ['pitch', 'roll'] },
  3: { left: ['pitch', 'roll'], right: ['throttle', 'yaw'] },
  4: { left: ['throttle', 'roll'], right: ['pitch', 'yaw'] },
} as const

export type RadioMode = keyof typeof RADIO_MODES
