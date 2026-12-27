import type { ValueFormat, Values } from './values'

const SET = /^\s*set\s+(\w+)\s*=\s*(.*?)\s*$/i
/** Commands of INAV that begin with the numbers of what they set. */
const NUMBERED =
  /^\s*(osd_layout\s+\d+\s+\d+|(?:osd_custom_elements|temp_sensor)\s+\d+)\s+(.*?)\s*$/i
/**
 * The grid of HD goggles. They tell it to Betaflight themselves, and usual builds have no setting for
 * it, so it is kept in a comment.
 */
const NOTE = /^#\s*(osd_canvas_\w+)\s*=\s*(\d+)\s*$/
const FIRMWARE = /^#\s*(INAV|Betaflight)\b/i
/** Everything after these lines would not be saved. */
const END = /^\s*(#\s*save configuration|batch\s+end|save)\b/i

function readLine(text: string) {
  const set = SET.exec(text) ?? NOTE.exec(text)

  if (set) {
    return { name: set[1].toLowerCase(), value: set[2] }
  }

  const numbered = NUMBERED.exec(text)

  return numbered && { name: numbered[1].toLowerCase().replace(/\s+/g, ' '), value: numbered[2] }
}

/** Whether the flight controller has no such setting. */
export const isNote = (name: string) => name.startsWith('osd_canvas_')

function writeLine(name: string, value: string) {
  if (isNote(name)) {
    return `# ${name} = ${value}`
  }

  return name.includes(' ') ? `${name} ${value}` : `set ${name} = ${value}`
}

const splitLines = (text: string) => text.split(/\r?\n/)

const countCommands = (text: string) =>
  splitLines(text).filter((line) => readLine(line) && !NOTE.test(line)).length

/** The name in the header of a dump. */
export const firmwareName = (source: string) =>
  splitLines(source)
    .map((line) => FIRMWARE.exec(line)?.[1].toLowerCase())
    .find((name) => name === 'inav' || name === 'betaflight')

/**
 * Reads the output of dump and diff. Settings of a profile are there several times, and the first
 * profile is taken.
 */
export function readCommands(source: string) {
  const values = new Map<string, string>()

  for (const text of splitLines(source)) {
    const line = readLine(text)

    if (line && !values.has(line.name)) {
      values.set(line.name, line.value)
    }
  }

  return values
}

/** Without a filter the whole text is written. */
function writeCommands(
  source: string,
  changes: ReadonlyMap<string, string>,
  filter?: (name: string) => boolean,
) {
  const isIncluded = filter ?? (() => true)
  const left = new Map(changes)
  const lines: string[] = []

  for (const text of splitLines(source)) {
    const line = readLine(text)

    if (!line) {
      if (!filter || FIRMWARE.test(text)) {
        lines.push(text)
      }

      continue
    }

    if (!isIncluded(line.name)) {
      continue
    }

    const value = changes.get(line.name)

    left.delete(line.name)
    lines.push(value === undefined ? text : writeLine(line.name, value))
  }

  while (lines.at(-1)?.trim() === '') {
    lines.pop()
  }

  const added = [...left]
    .filter(([name]) => isIncluded(name))
    .map(([name, value]) => writeLine(name, value))

  const end = lines.findIndex((line) => END.test(line))

  lines.splice(end === -1 ? lines.length : end, 0, ...added)

  if (!lines.some((line) => /^\s*save\b/i.test(line))) {
    lines.push('save')
  }

  return [...lines, ''].join(source.includes('\r\n') ? '\r\n' : '\n')
}

interface PositionFormat {
  isPosition: (name: string) => boolean
  parse: (text: string) => number
  format: (value: number) => string
}

interface CliFormatOptions {
  /** What the firmware uses until a setting is changed. A diff leaves it out. */
  initial: Values
  /** Settings that have names for their values. */
  choices: Partial<Record<string, readonly string[]>>
  /** For positions that are not written as one number. */
  positions?: PositionFormat
}

export interface CliFormat {
  format: ValueFormat
  /** The value as the command line shows it. */
  valueText: (name: string, value: number) => string
  /** The command that changes a setting. */
  command: (name: string, value: number) => string
}

/** Keeps the settings of a dump or a diff that the firmware is known to have. */
export function createCliFormat(options: CliFormatOptions): CliFormat {
  const { initial, choices, positions } = options

  const readValue = (name: string, text: string) => {
    if (positions?.isPosition(name)) {
      return positions.parse(text)
    }

    const names = choices[name]

    if (!names) {
      return Number(text)
    }

    const index = names.indexOf(text.toUpperCase())

    return index === -1 ? NaN : index
  }

  const valueText = (name: string, value: number) =>
    positions?.isPosition(name)
      ? positions.format(value)
      : (choices[name]?.[value] ?? String(value))

  const format: ValueFormat = {
    parse: (source) => {
      const values = new Map(initial)

      for (const [name, text] of readCommands(source)) {
        const value = values.has(name) ? readValue(name, text) : NaN

        if (Number.isFinite(value)) {
          values.set(name, value)
        }
      }

      return values
    },
    write: (source, changes, filter) =>
      writeCommands(
        source,
        new Map([...changes].map(([name, value]) => [name, valueText(name, value)])),
        filter,
      ),
    count: countCommands,
  }

  const command = (name: string, value: number) => writeLine(name, valueText(name, value))

  return { format, valueText, command }
}
