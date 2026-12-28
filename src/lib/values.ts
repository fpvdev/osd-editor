import { mapHistory, type History } from './history'

/** A text without the settings that are needed. The message is for the user. */
export class ParamsError extends Error {}

export const UNREADABLE = 'The browser could not read it.'

export const readingProblem = (cause: unknown) =>
  cause instanceof ParamsError ? cause.message : UNREADABLE

/** Settings of a flight controller by name. */
export type Values = ReadonlyMap<string, number>
export type Changes = [name: string, value: number][]

export const isSameValues = (a: Values, b: Values) =>
  a.size === b.size && [...a].every(([name, value]) => b.get(name) === value)

/** How the settings are written to a file. */
export interface ValueFormat {
  parse: (source: string) => Values
  /**
   * Writes the changes into the text of the opened file, so that the rest of it stays the same.
   * Without a filter all of the file is written.
   */
  write: (source: string, changes: Values, filter?: (name: string) => boolean) => string
  /** How many settings the text has. */
  count: (text: string) => number
}

/** Tells what to do with an exported file. */
export interface FileGuide {
  extension: string
  /** What the firmware calls its settings. */
  unit: string
  text: string
  /** The text goes to a command line, so it can be copied instead of saved. */
  isPasted: boolean
}

/** Leaves out the changes that give the value of the file again. */
export function applyChanges(base: Values, changes: Values, added: Iterable<[string, number]>) {
  const next = new Map(changes)

  for (const [name, value] of added) {
    if (base.get(name) === value) {
      next.delete(name)
    } else {
      next.set(name, value)
    }
  }

  return next
}

/** Makes the written values a part of the source. The history keeps the same steps. */
export function acceptChanges(
  { parse, write }: ValueFormat,
  source: string,
  history: History<Values>,
  written: Values,
) {
  const base = parse(source)

  const rebase = (changes: Values): Values => {
    const next = new Map(changes)

    for (const [name, value] of written) {
      const before = changes.get(name) ?? base.get(name)

      if (before === undefined || before === value) {
        next.delete(name)
      } else {
        next.set(name, before)
      }
    }

    return next
  }

  return { source: write(source, written), history: mapHistory(history, rebase) }
}
