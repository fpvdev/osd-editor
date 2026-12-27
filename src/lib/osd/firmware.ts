import { symbolByName, type Firmware } from '../symbols'

import type { DrawnElement, Write } from './display'

export interface Placement<Id extends string> {
  id: Id
  x: number
  y: number
  /** Some elements of Betaflight have several looks, counted from one. */
  type?: number
}

export interface Layout<Id extends string, Settings> {
  /** Only the elements that are on. */
  elements: Placement<Id>[]
  settings: Settings
}

/** A text of an element, placed relative to it. */
export interface Part {
  text: string
  x?: number
  y?: number
  /** Font page. */
  page?: number
  isBlinking?: boolean
}

export type Drawing = string | Part | Part[]

export function toWrites({ x, y }: { x: number; y: number }, drawing: Drawing, isHidden: boolean) {
  const parts = Array.isArray(drawing) ? drawing : [drawing]

  return parts
    .map((part) => (typeof part === 'string' ? { text: part } : part))
    .filter(({ text, isBlinking }) => text && !(isBlinking && isHidden))
    .map((part): Write => ({
      x: x + (part.x ?? 0),
      y: y + (part.y ?? 0),
      page: part.page ?? 0,
      text: part.text,
    }))
}

/** Uses the first page when the font does not have the others. */
export const limitPages = <Id extends string>(drawn: DrawnElement<Id>[], fontPages: number) =>
  drawn.map(({ id, writes }) => ({
    id,
    writes: writes.map((write) => ({ ...write, page: write.page < fontPages ? write.page : 0 })),
  }))

/** Returns the character of SYM_NAME, or one of those after it. */
export function symbolText(firmware: Firmware) {
  const codes = new Map<string, number>()

  return (name: string, offset = 0) => {
    const code = codes.get(name) ?? symbolByName(firmware, `SYM_${name}`)

    codes.set(name, code)

    return String.fromCharCode(code + offset)
  }
}

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

export const spaces = (value: number, width: number) => String(value).padStart(width)
export const zeros = (value: number, width: number) => String(value).padStart(width, '0')

/** Rounds like lrintf, with halves to the even number. */
export function roundEven(value: number) {
  const floor = Math.floor(value)
  const rest = value - floor

  if (rest === 0.5) {
    return floor % 2 === 0 ? floor : floor + 1
  }

  return Math.round(value)
}
