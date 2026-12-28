import { expect, test } from 'vitest'

import { isBlackbox, readBlackbox, readRevision } from '../blackbox'

import { writeBlackbox, type Frame } from './blackboxFile'

const SETTINGS = { 'Firmware revision': 'INAV 9.0.1 (abc) TARGET', vbatref: '1600' }

/** PREDICTOR of frames.ts */
const NONE = 0
const PREVIOUS = 1
const LINE = 2
const HOME = 7
const BATTERY = 9

const FIELDS = {
  I: { names: ['time', 'vbat', 'navPos[2]'], predictors: [NONE, BATTERY, NONE] },
  P: { names: ['time', 'vbat', 'navPos[2]'], predictors: [LINE, PREVIOUS, PREVIOUS] },
  G: { names: ['GPS_coord[0]', 'GPS_coord[1]'], predictors: [HOME, HOME] },
  H: { names: ['GPS_home[0]', 'GPS_home[1]'] },
  S: { names: ['flightModeFlags'] },
}

const FRAMES: Frame[] = [
  { type: 'S', values: [1] },
  { type: 'H', values: [500, -700] },
  { type: 'I', values: [2_000_000, -20, 100] },
  { type: 'G', values: [5, 6] },
  { type: 'P', values: [10_000, -1, 50] },
  { type: 'P', values: [0, 0, -200] },
]

const write = (frames = FRAMES) => writeBlackbox(SETTINGS, FIELDS, frames)

test('reads the frames of a flight', () => {
  const log = readBlackbox(write(), () => true)

  expect(log.sessions).toMatchObject([{ start: 2, end: 2.02, clock: 2 }])

  expect(log.main).toMatchObject({
    times: [2, 2.01, 2.02],
    numbers: { vbat: [1580, 1579, 1579], 'navPos[2]': [100, 150, -50] },
  })

  expect(log.gps.numbers).toEqual({ 'GPS_coord[0]': [505], 'GPS_coord[1]': [-694] })
  expect(log.slow).toMatchObject({ times: [2], numbers: { flightModeFlags: [1] } })
})

test('puts the flights of a log one after another', () => {
  const { sessions } = readBlackbox(new Uint8Array([...write(), ...write()]), () => true)

  expect(sessions.map(({ isRestarted }) => isRestarted)).toEqual([true, true])
  expect(sessions[1].start).toBeGreaterThan(sessions[0].end)
  expect(sessions[1].clock).toBe(2)
})

test('goes on after damaged bytes', () => {
  const start = write(FRAMES.slice(0, 5))
  const later = writeBlackbox({}, {}, [{ type: 'I', values: [2_100_000, 0, 7] }]).slice(-9)
  const from = later.indexOf('I'.charCodeAt(0))
  const { main } = readBlackbox(
    new Uint8Array([...start, 200, 201, 202, ...later.slice(from)]),
    () => true,
  )

  expect(main.numbers['navPos[2]'].at(-1)).toBe(7)
})

test('goes on after a long pause that the log does not tell about', () => {
  const later = [0, 1, 2, 3].map((i): Frame => ({
    type: 'I',
    values: [32_000_000 + i * 32_000, 0, i],
  }))
  const { main, sessions } = readBlackbox(write([...FRAMES, ...later]), () => true)

  expect(main.numbers['navPos[2]'].slice(-2)).toEqual([2, 3])
  expect(sessions[0].end).toBeCloseTo(32.096)
})

test('leaves out one frame with a wrong time', () => {
  const wrong: Frame = { type: 'I', values: [900_000_000, 0, 1] }
  const right: Frame = { type: 'I', values: [2_100_000, 0, 2] }
  const { sessions } = readBlackbox(write([...FRAMES, wrong, right]), () => true)

  expect(sessions[0].end).toBeCloseTo(2.1)
})

test('recognizes the log and its firmware', () => {
  expect(isBlackbox(write())).toBe(true)
  expect(isBlackbox(new Uint8Array(100))).toBe(false)
  expect(readRevision(write())).toBe('INAV 9.0.1 (abc) TARGET')
})
