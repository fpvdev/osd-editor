const SET = /^\s*set\s+(\w+)\s*=\s*(.*?)\s*$/i
/** Commands of INAV that begin with the numbers of what they set. */
const NUMBERED =
  /^\s*(osd_layout\s+\d+\s+\d+|(?:osd_custom_elements|temp_sensor)\s+\d+)\s+(.*?)\s*$/i
const FIRMWARE = /^#\s*(INAV|Betaflight)\b/i
/** Everything after these lines would not be saved. */
const END = /^\s*(#\s*save configuration|batch\s+end|save)\b/i

function readLine(text: string) {
  const set = SET.exec(text)

  if (set) {
    return { name: set[1].toLowerCase(), value: set[2] }
  }

  const numbered = NUMBERED.exec(text)

  return numbered && { name: numbered[1].toLowerCase().replace(/\s+/g, ' '), value: numbered[2] }
}

const writeLine = (name: string, value: string) =>
  name.includes(' ') ? `${name} ${value}` : `set ${name} = ${value}`

const splitLines = (text: string) => text.split(/\r?\n/)

export const countCommands = (text: string) => splitLines(text).filter(readLine).length

/** The name in the header of a dump. */
export const firmwareName = (source: string) =>
  splitLines(source)
    .map((line) => FIRMWARE.exec(line)?.[1].toLowerCase())
    .find(Boolean)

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
export function writeCommands(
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
