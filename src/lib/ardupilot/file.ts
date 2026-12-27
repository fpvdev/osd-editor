import type { FileGuide, ValueFormat } from '../values'

import { paramType, type Params } from './params'

export class ParamsError extends Error {}

const VALUE = String.raw`([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)`

/** Mission Planner and MAVProxy have a name and a value. */
const PLAIN_LINE = new RegExp(
  String.raw`^(\s*([A-Z][A-Z0-9_]*)(\s*[,=]\s*|\s+))${VALUE}(?=$|[\s,@#])`,
  'i',
)

/** QGroundControl puts the vehicle and the component before the name, and the type at the end. */
const QGROUNDCONTROL_LINE = new RegExp(
  String.raw`^(\s*(\d+\s+\d+)\s+([A-Z][A-Z0-9_]*)\s+)${VALUE}(?=\s+\d+\s*$)`,
  'i',
)

const QGROUNDCONTROL_TYPES = { int8: 2, int16: 4, int32: 6, float: 9 }

interface Line {
  name: string
  value: number
  /** The text around the value. */
  before: string
  after: string
  /** How to write one more parameter in the same way. */
  add: (name: string, value: number) => string
}

function readLine(text: string): Line | null {
  const long = QGROUNDCONTROL_LINE.exec(text)

  if (long) {
    const [all, before, ids, name, value] = long

    return {
      name,
      value: Number(value),
      before,
      after: text.slice(all.length),
      add: (added, next) =>
        [...ids.split(/\s+/), added, next, QGROUNDCONTROL_TYPES[paramType(added)]].join('\t'),
    }
  }

  const plain = PLAIN_LINE.exec(text)

  if (!plain) {
    return null
  }

  const [all, before, name, separator, value] = plain

  return {
    name,
    value: Number(value),
    before,
    after: text.slice(all.length),
    add: (added, next) => (separator.trim() ? `${added},${next}` : `${added.padEnd(16)} ${next}`),
  }
}

const splitLines = (text: string) => text.split(/\r?\n/)

const countParams = (text: string) => splitLines(text).filter(readLine).length

/** Reads the files of Mission Planner, QGroundControl and MAVProxy. */
export function parseParams(text: string): Params {
  const params = new Map<string, number>()

  for (const line of splitLines(text)) {
    const read = readLine(line)

    if (read) {
      params.set(read.name, read.value)
    }
  }

  if (params.size === 0) {
    throw new ParamsError('There are no parameters in this file.')
  }

  return params
}

export function checkScreens(params: Params) {
  if ([...params.keys()].some((name) => /^OSD\d_/.test(name))) {
    return
  }

  throw new ParamsError(
    params.get('OSD_TYPE') === 0
      ? 'The OSD is off in this file. Set OSD_TYPE, restart the flight controller and save the parameters again.'
      : 'There are no OSD screens in this file.',
  )
}

const isQGroundControl = (source: string) =>
  splitLines(source).some((line) => QGROUNDCONTROL_LINE.test(line))

export const isOsdParam = (name: string) => name.startsWith('OSD') || name === 'MSP_OPTIONS'

/**
 * Writes the changes into the text of the opened file, so that the rest of it stays the same.
 * Without a filter all of the file is written.
 */
export function writeParams(
  source: string,
  changes: Params,
  filter?: (name: string) => boolean,
): string {
  const isIncluded = filter ?? (() => true)
  const left = new Map(changes)
  const lines: string[] = []
  let add: Line['add'] = (name, value) => `${name},${value}`

  for (const text of splitLines(source)) {
    const line = readLine(text)

    if (!line) {
      if (!filter || /^#.*Vehicle/i.test(text)) {
        lines.push(text)
      }

      continue
    }

    add = line.add

    if (!isIncluded(line.name)) {
      continue
    }

    const value = changes.get(line.name)

    left.delete(line.name)
    lines.push(value === undefined ? text : `${line.before}${value}${line.after}`)
  }

  while (lines.at(-1)?.trim() === '') {
    lines.pop()
  }

  lines.push(
    ...[...left].filter(([name]) => isIncluded(name)).map(([name, value]) => add(name, value)),
    '',
  )

  return lines.join(source.includes('\r\n') ? '\r\n' : '\n')
}

export const PARAM_FORMAT: ValueFormat = {
  parse: parseParams,
  write: writeParams,
  count: countParams,
}

export function fileGuide(source: string): FileGuide {
  const isQgc = isQGroundControl(source)

  return {
    extension: isQgc ? 'params' : 'param',
    unit: 'parameter',
    text: `Load the file in ${isQgc ? 'QGroundControl' : 'Mission Planner or MAVProxy'} to write it.`,
    isPasted: false,
  }
}
