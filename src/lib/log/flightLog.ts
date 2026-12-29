import type { Sticks } from '../osd/sticks'
import type { Firmware } from '../symbols'
import type { Values } from '../values'

import type { Flight } from './flights'
import type { Place } from './location'
import type { ModeSpan } from './modes'
import type { Positions } from './positions'
import type { LogScene, SceneOptions } from './scene'

/** When the aircraft began to fly to a waypoint. */
export interface WaypointStart {
  number: number
  time: number
}

export interface Waypoint extends Place {
  number: number
}

/** What the flight controller had to fly from a time on. */
export interface Mission {
  time: number
  waypoints: Waypoint[]
}

/** Radians. */
export interface Horizon {
  rollAt: (time: number) => number
  /** Up is positive. */
  pitchAt: (time: number) => number
}

/** A log of any firmware. The times are in seconds since the flight controller started. */
export interface FlightLog {
  firmware: Firmware
  /** Null when it is something else or not known. */
  aircraft: 'plane' | 'quad' | null
  /** The layout of the OSD, as a file would have it. Null when the log does not have it. */
  layout: string | null
  start: number
  end: number
  /** How many seconds of the log are in a real one. */
  clockRate: number
  flights: Flight[]
  modes: ModeSpan[]
  waypoints: WaypointStart[]
  /** In the order of time. */
  missions: Mission[]
  /** When the longest time with the motors armed began. Cameras start to record then. */
  armedFrom: number
  /** Radians. */
  rollAt: (time: number) => number
  /** The attitude without small turns, to be drawn. Null when it is not known. */
  horizon: Horizon | null
  /** Where the nose points, in radians from north. Null when it is not known. */
  headingAt: ((time: number) => number) | null
  /** How fast the aircraft turns to the right, in radians per second. Null when it is not known. */
  gyro: { rollAt: (time: number) => number; yawAt: (time: number) => number } | null
  /** What the pilot did with the radio. Null when it is not known. */
  sticksAt: ((time: number) => Sticks) | null
  /** Meters per second. Null when it is not known. */
  groundSpeedAt: ((time: number) => number) | null
  /** Meters per second. Null when it is not known. */
  airspeedAt: ((time: number) => number) | null
  /** Null when the log has no places of the aircraft. */
  positions: Positions | null
  /** Elements that are not shown, because the log does not have their values. */
  missing: ReadonlySet<string>
  createScene: (options: SceneOptions) => LogScene
  /** Finds which screen the pilot saw at a time. */
  followScreens: (values: Values) => (time: number) => number
}
