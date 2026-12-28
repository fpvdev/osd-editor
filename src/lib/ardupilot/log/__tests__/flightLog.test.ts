import { describe, expect, it } from 'vitest'

import { ParamsError } from '../../../values'
import { clockRate } from '../clock'
import { readLog } from '../flightLog'

const TYPES = {
  PARM: { id: 1, codes: 'QNf', labels: 'TimeUS,Name,Value' },
  ATT: { id: 2, codes: 'QccC', labels: 'TimeUS,Roll,Pitch,Yaw' },
  ARM: { id: 3, codes: 'QB', labels: 'TimeUS,ArmState' },
  MODE: { id: 4, codes: 'QB', labels: 'TimeUS,Mode' },
  MSG: { id: 5, codes: 'QZ', labels: 'TimeUS,Message' },
}

const HEADER = [0xa3, 0x95]

const SIZES: Record<string, number> = { Q: 8, N: 16, Z: 64, f: 4, c: 2, C: 2, B: 1 }

const pad = (value: string, size: number) =>
  Array.from({ length: size }, (_, i) => value.charCodeAt(i) || 0)

function pack(code: string, value: number | string) {
  const view = new DataView(new ArrayBuffer(SIZES[code]))

  if (typeof value === 'string') {
    return pad(value, SIZES[code])
  }

  if (code === 'Q') {
    view.setBigUint64(0, BigInt(value * 1e6), true)
  } else if (code === 'f') {
    view.setFloat32(0, value, true)
  } else if (code === 'c') {
    view.setInt16(0, value * 100, true)
  } else if (code === 'C') {
    view.setUint16(0, value * 100, true)
  } else {
    view.setUint8(0, value)
  }

  return [...new Uint8Array(view.buffer)]
}

const formats = Object.entries(TYPES).flatMap(([name, { id, codes, labels }]) => {
  const length = 3 + [...codes].reduce((sum, code) => sum + SIZES[code], 0)

  return [...HEADER, 128, id, length, ...pad(name, 4), ...pad(codes, 16), ...pad(labels, 64)]
})

const record = (name: keyof typeof TYPES, ...values: (number | string)[]) => [
  ...HEADER,
  TYPES[name].id,
  ...values.flatMap((value, i) => pack(TYPES[name].codes[i], value)),
]

const bufferOf = (...parts: number[][]) => new Uint8Array(parts.flat()).buffer

const PARAMS = [record('PARM', 1, 'OSD_TYPE', 5), record('PARM', 1, 'OSD1_ENABLE', 1)]

describe('readLog', () => {
  it('reads the layout, the sensors and the events', () => {
    const log = readLog(
      bufferOf(
        formats,
        ...PARAMS,
        record('MSG', 1, 'ArduPlane V4.7.0'),
        record('ATT', 2, 0, 0, 350),
        record('MODE', 2, 5),
        record('ARM', 10, 1),
        // Damaged bytes.
        [0xa3, 0x95, 77, 1, 2, 3],
        record('ATT', 12, 20, 10, 10),
        record('ARM', 40, 0),
      ),
    )

    expect(log.params.get('OSD1_ENABLE')).toBe(1)
    expect(log).toMatchObject({ start: 2, end: 40, armedFrom: 10, clockRate: 1 })
    expect(log.isArmedAt(9)).toBe(false)
    expect(log.isArmedAt(11)).toBe(true)
    // Between two records, over the north.
    const { roll, yaw } = log.sensorsAt(7)

    expect(roll).toBeCloseTo(Math.PI / 18)
    expect(Math.cos(yaw)).toBeCloseTo(1)

    expect(log.flights).toEqual([{ armed: 10, takeoff: null, disarmed: 40 }])
  })

  it('refuses other files', () => {
    expect(() => readLog(bufferOf([1, 2, 3]))).toThrow(ParamsError)
    expect(() => readLog(bufferOf(formats, ...PARAMS))).toThrow('no flight')
  })
})

describe('clockRate', () => {
  const gps = (rate: number, length: number) => {
    const seconds = Array.from({ length }, (_, i) => i)

    return {
      times: seconds.map((second) => 50 + second * rate),
      numbers: {
        Status: seconds.map(() => 3),
        GWk: seconds.map(() => 2400),
        GMS: seconds.map((second) => second * 1000),
      },
      texts: {},
    }
  }

  it('compares the clock with the GPS', () => {
    expect(clockRate(gps(1.0028, 300))).toBeCloseTo(1.0028, 6)
  })

  it('does not trust short or wrong data', () => {
    expect(clockRate(gps(1.0028, 30))).toBe(1)
    expect(clockRate(gps(1.5, 300))).toBe(1)
  })
})
