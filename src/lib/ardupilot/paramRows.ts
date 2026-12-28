import { shorten } from '../mavlink/paramFile'

import { isSameValue } from './device'
import type { ParamDoc, ParamDocs } from './docs'
import type { Params } from './params'

export interface ParamRow {
  name: string
  doc: ParamDoc | undefined
  value: number
  /** In the opened file. */
  original: number | undefined
  /** The default of the firmware. */
  initial: number | undefined
  isChanged: boolean
  isCustom: boolean
}

interface RowSources {
  base: Params
  params: Params
  defaults: Params | undefined
  docs: ParamDocs | null
}

const { compare } = new Intl.Collator('en', { numeric: true })

export function createRows({ base, params, defaults, docs }: RowSources): ParamRow[] {
  const sorted = [...params].toSorted(([a], [b]) => compare(a, b))

  return sorted.map(([name, value]) => {
    const doc = docs?.get(name)

    const row = {
      value,
      original: base.get(name),
      initial: defaults?.get(name),
    }

    return {
      name,
      doc,
      ...row,
      isChanged: !isSameValue(row.value, row.original),
      // The firmware sets some of the values on its own.
      isCustom: row.initial !== undefined && !doc?.readOnly && !isSameValue(row.value, row.initial),
    }
  })
}

/** SERVO1_MIN and SERVO16_MIN are in one group. */
export const groupOf = (name: string) => name.split('_')[0].replace(/(?<=\D)\d+$/, '')

export function groupRows(rows: ParamRow[]) {
  const counts = new Map<string, number>()

  for (const { name } of rows) {
    counts.set(groupOf(name), (counts.get(groupOf(name)) ?? 0) + 1)
  }

  return [...counts].map(([id, count]) => ({ id, count }))
}

/** Every word must be in the name or the description. Matches of the name are the first ones. */
export function searchRows(rows: ParamRow[], query: string) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)

  if (words.length === 0) {
    return rows
  }

  const [inName, inLabel, inText]: ParamRow[][] = [[], [], []]

  for (const row of rows) {
    const name = row.name.toLowerCase()
    const label = `${name} ${row.doc?.label.toLowerCase() ?? ''}`

    if (words.every((word) => name.includes(word))) {
      inName.push(row)
    } else if (words.every((word) => label.includes(word))) {
      inLabel.push(row)
    } else if (words.every((word) => `${label} ${row.doc?.text.toLowerCase()}`.includes(word))) {
      inText.push(row)
    }
  }

  return [...inName, ...inLabel, ...inText]
}

export const formatValue = (value: number) =>
  String(Number.isInteger(value) ? value : shorten(Math.fround(value)))

/** 0.01 for 2.75, for the parameters without a known step. */
export const lastDigitOf = (value: number) => {
  const [, fraction = ''] = formatValue(value).split('.')

  return 10 ** -fraction.length
}

export const hasBit = (value: number, bit: number) => ((value >>> bit) & 1) === 1
export const toggleBit = (value: number, bit: number) => value ^ (1 << bit)

/** What the number means, for lists of values and bits. */
export function meaningOf(doc: ParamDoc | undefined, value: number) {
  if (doc?.values) {
    return doc.values.find(([known]) => known === value)?.[1]
  }

  if (!doc?.bits) {
    return undefined
  }

  const names = doc.bits.filter(([bit]) => hasBit(value, bit)).map(([, label]) => label)

  return names.join(', ') || 'None'
}

export const isOutOfRange = (doc: ParamDoc | undefined, value: number) =>
  doc?.range !== undefined &&
  !doc.values?.some(([known]) => known === value) &&
  (value < doc.range[0] || value > doc.range[1])
