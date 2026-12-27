import type { Firmware } from '../symbols'
import type { Values } from '../values'

/** What a flight controller has. */
export interface Reading {
  firmware: Firmware
  board: string | null
  /** The text of a file with the same values. */
  source: string
  params: Values
  /** Only newer versions of ArduPilot send them. */
  defaults?: Values
}

export interface ParamChange {
  name: string
  from: number | undefined
  to: number
  /** The name in the other version of ArduPilot that the value comes from. */
  origin?: string
}

export interface WriteFailure {
  name: string
  /** What the flight controller has now. Null when it does not answer. */
  actual: number | null
}

/** The text of a parameter file. */
export const toSource = (params: Iterable<[string, number]>) =>
  [...params].map(([name, value]) => `${name},${value}\n`).join('')
