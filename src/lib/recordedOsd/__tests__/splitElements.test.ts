import { describe, expect, it } from 'vitest'

import { createDisplay } from '../../osd/display'
import { arrangeRecordings } from '../arrangeRecordings'
import type { Recording } from '../readRecording'
import { recordedValues } from '../recordedModel'
import { createRecordedScreen } from '../recordedScreen'

/** The symbols of Betaflight that the frames below have. */
const SYMBOLS: Record<string, number> = {
  '[': 0x1e,
  ']': 0x1f,
  '^': 0x68,
  '~': 0x97,
  v: 0x06,
  a: 0x9a,
  '=': 0x84,
  '+': 0x73,
}

const display = createDisplay({ columns: 24, rows: 6 })

const glyphOf = (character: string) => SYMBOLS[character] ?? character.charCodeAt(0)

const draw = (rows: string[]) =>
  Uint16Array.from(
    [
      ...Array.from({ length: display.rows }, (_, y) =>
        (rows[y] ?? '').padEnd(display.columns),
      ).join(''),
    ],
    (character) => (character === ' ' ? 0 : glyphOf(character)),
  )

function record(frames: string[][]) {
  const glyphs = frames.map(draw)

  const recording: Recording = {
    firmware: 'betaflight',
    display,
    times: frames.map((_, i) => i),
    isCountedInFrames: false,
    glyphsOf: (frame) => glyphs[frame],
  }

  return arrangeRecordings([{ name: 'flight.osd', recording }])[0]
}

const FLIGHT = [
  ['[] 9 ^~9.9v 3.1a', '  ==+==   ANGL', 'LOW BATTERY'],
  ['[]12 ^~10.1v3.0a', '  = + =   ANGL', ''],
  ['[]12 ^~10.1v2.9a', '  ==+==   ACRO', ''],
]

/** Longer than the flight, as when the goggles record before it. */
const EMPTY = Array.from({ length: 9 }, () => [])

const STATS = ['', '', '', '  --- STATS ---', '  MAX CURRENT : 12a', '  MIN BATTERY : 9.1v']

describe('splitElements', () => {
  it('finds the elements by their icons, units and gaps', () => {
    const { screens } = record(FLIGHT)

    expect(screens.map(({ elements }) => elements.map(({ label }) => label).toSorted())).toEqual([
      [
        ...['Battery voltage', 'Crosshair', 'Current', 'Flight mode', 'Home direction', 'Horizon'],
        ...['Satellites', '“LOW BATTERY”'],
      ],
    ])
  })

  it('keeps the statistics as one element', () => {
    const { screens, screenOf } = record([...EMPTY, ...FLIGHT, STATS])

    expect(screenOf(0)).toBe(0)
    expect(screenOf(EMPTY.length + 3)).toBe(1)
    expect(screens[1].elements.map(({ label }) => label)).toEqual(['Screen “STATS”'])
  })

  it('moves an element and hides another one', () => {
    const recording = record(FLIGHT)
    const { elements } = recording.screens[0]
    const idOf = (label: string) => elements.find((element) => element.label === label)!.id

    const values = new Map([
      ...recordedValues(elements, display.columns),
      [`${idOf('Current')}_Y`, 2],
      [`${idOf('Satellites')}_ON`, 0],
    ])

    const { scene } = createRecordedScreen(recording, values)
    const cells = scene.cellsAt(1)
    const isFilled = (x: number, y: number) => cells.has(y * display.columns + x)

    expect(isFilled(0, 0)).toBe(false)
    expect(isFilled(3, 0)).toBe(false)
    expect(isFilled(6, 0)).toBe(true)
    expect(isFilled(12, 0)).toBe(false)
    expect(isFilled(12, 2)).toBe(true)
  })
})
