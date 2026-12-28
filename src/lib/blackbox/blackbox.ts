import type { LogTable } from '../log/series'
import { ParamsError } from '../values'

import { readFrames } from './frames'
import { findHeaders, readHeader, type FrameFormat, type Header } from './header'

const MICROSECONDS = 1e6
/** Main frames come up to thousands of times a second, which the OSD does not need. */
const SHORTEST_STEP = 0.005
/** Seconds between two flights when the time between them is not known. */
const GAP = 1
/** A longer pause means that the flight controller was started again. */
const LONGEST_GAP = 1800

/** One flight with the motors armed. */
export interface Session {
  settings: Header['settings']
  /** Seconds, on the same scale as the records. */
  start: number
  end: number
  /** What the clock of the flight controller showed at the start. */
  clock: number
  /** The flight controller was switched on after the flight before this one. */
  isRestarted: boolean
}

/** The flights of a log one after another. */
export interface Blackbox {
  sessions: Session[]
  /** Records that come many times a second. */
  main: LogTable
  gps: LogTable
  /** States that are written when they change. */
  slow: LogTable
  home: LogTable
}

type TableName = 'main' | 'gps' | 'slow' | 'home'

/** Collects the columns that are needed. */
function createTable(format: FrameFormat | undefined, isWanted: (name: string) => boolean) {
  const table: LogTable = { times: [], numbers: {}, texts: {} }

  const columns = (format?.fields ?? []).flatMap(({ name }, i) =>
    isWanted(name) ? [{ i, column: (table.numbers[name] = []) as number[] }] : [],
  )

  const add = (time: number, values: number[]) => {
    table.times.push(time)

    for (const { i, column } of columns) {
      column.push(values[i])
    }
  }

  return { table, add }
}

function readSession(
  bytes: Uint8Array,
  start: number,
  end: number,
  isWanted: (name: string) => boolean,
) {
  const header = readHeader(bytes, start)
  const { I, G, S, H } = header.formats
  const main = createTable(I, isWanted)
  const gps = createTable(G, isWanted)
  const slow = createTable(S, isWanted)
  const home = createTable(H, isWanted)
  let from: number | null = null
  let to = 0

  // The first states come before the first time.
  const toSeconds = (time: number | null) => (time ?? 0) / MICROSECONDS

  readFrames(bytes, header, end, {
    onMain: (time, values) => {
      const seconds = toSeconds(time)

      from ??= seconds
      to = seconds

      if (seconds - (main.table.times.at(-1) ?? -1) >= SHORTEST_STEP) {
        main.add(seconds, values)
      }
    },
    onGps: (time, values) => gps.add(toSeconds(time), values),
    onSlow: (time, values) => slow.add(toSeconds(time), values),
    onHome: (time, values) => home.add(toSeconds(time), values),
  })

  if (from === null) {
    return null
  }

  return {
    settings: header.settings,
    start: from,
    end: to,
    tables: { main: main.table, gps: gps.table, slow: slow.table, home: home.table },
  }
}

type ReadSession = NonNullable<ReturnType<typeof readSession>>

/** Tells how much later every flight is on the common scale. */
function placeSessions(sessions: ReadSession[]) {
  let previousEnd: number | null = null

  return sessions.map(({ start, end }) => {
    const gap = previousEnd === null ? null : start - previousEnd
    const isRestarted = gap === null || gap <= 0 || gap >= LONGEST_GAP
    const shift = previousEnd !== null && isRestarted ? previousEnd + GAP - start : 0

    previousEnd = end + shift

    return { shift, isRestarted }
  })
}

/** Puts the records of all flights into one table. */
function joinTables(sessions: ReadSession[], shifts: number[], name: TableName): LogTable {
  const joined: LogTable = { times: [], numbers: {}, texts: {} }
  const columns = new Set(sessions.flatMap(({ tables }) => Object.keys(tables[name].numbers)))

  for (const column of columns) {
    joined.numbers[column] = sessions.flatMap(
      ({ tables: { [name]: table } }) => table.numbers[column] ?? table.times.map(() => 0),
    )
  }

  joined.times = sessions.flatMap(({ tables, start }, i) =>
    tables[name].times.map((time) => Math.max(time, start) + shifts[i]),
  )

  return joined
}

export const isBlackbox = (bytes: Uint8Array) => findHeaders(bytes.subarray(0, 4096)).length > 0

/** The name and the version of the firmware. */
export const readRevision = (bytes: Uint8Array) =>
  readHeader(bytes, findHeaders(bytes)[0]).settings.get('Firmware revision') ?? ''

/** Reads the wanted fields. Throws when nothing was recorded. */
export function readBlackbox(bytes: Uint8Array, isWanted: (name: string) => boolean): Blackbox {
  const headers = findHeaders(bytes)

  const sessions = headers
    .map((start, i) => readSession(bytes, start, headers[i + 1] ?? bytes.length, isWanted))
    .filter((session) => session !== null)

  if (sessions.length === 0) {
    throw new ParamsError('There is no flight in this log.')
  }

  const places = placeSessions(sessions)
  const shifts = places.map(({ shift }) => shift)

  return {
    sessions: sessions.map(({ settings, start, end }, i) => ({
      settings,
      start: start + shifts[i],
      end: end + shifts[i],
      clock: start,
      isRestarted: places[i].isRestarted,
    })),
    main: joinTables(sessions, shifts, 'main'),
    gps: joinTables(sessions, shifts, 'gps'),
    slow: joinTables(sessions, shifts, 'slow'),
    home: joinTables(sessions, shifts, 'home'),
  }
}
