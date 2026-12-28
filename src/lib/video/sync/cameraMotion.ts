import { readData, type Track } from '../readVideo'

import type { Roll } from './findStart'
import { findField, readNumbers } from './protobuf'

/** Where DJI air units write the serial number and the attitude of the camera. */
const SERIAL = [2, 2, 3, 1]
const ATTITUDE = [3, 2, 16, 1]

const FLOATS = 4
const FLOAT_SIZE = 4

/** Seconds between the attitudes that a speed is counted from. */
const SPAN = 0.1
/** How far the length of an attitude can be from 1. */
const TOLERANCE = 0.01

type Quaternion = [w: number, x: number, y: number, z: number]

/** The floats of the attitude are mixed with the letters of the serial number by XOR. */
function readAttitude(packet: Uint8Array, serial: DataView): Quaternion | null {
  const field = findField(packet, ATTITUDE)
  const numbers = field && readNumbers(field)

  if (numbers?.length !== FLOATS) {
    return null
  }

  const view = new DataView(new ArrayBuffer(FLOATS * FLOAT_SIZE))

  const attitude = numbers.map((number, i) => {
    const at = i * FLOAT_SIZE

    view.setUint32(at, number ^ serial.getUint32(at, true), true)

    return view.getFloat32(at, true)
  }) as Quaternion

  return Math.abs(Math.hypot(...attitude) - 1) < TOLERANCE ? attitude : null
}

/** The angle around the axis of the camera between two attitudes that are close. */
function rollBetween([w1, x1, y1, z1]: Quaternion, [w2, x2, y2, z2]: Quaternion) {
  const cosine = w1 * w2 + x1 * x2 + y1 * y2 + z1 * z2
  const sine = w1 * x2 - x1 * w2 - y1 * z2 + z1 * y2

  // The same attitude can also be written with the opposite sign.
  return 2 * sine * Math.sign(cosine)
}

async function readSerial(file: Blob, track: Track) {
  const { value: first } = await readData(file, track.samples.slice(0, 1)).next()
  const text = first && findField(first.data, SERIAL)
  const bytes = new Uint8Array(FLOATS * FLOAT_SIZE)

  bytes.set(text?.subarray(0, bytes.length) ?? [])

  return new DataView(bytes.buffer)
}

/** Reads how the camera rolled from its gyroscope. It is empty when the format is not known. */
export async function readCameraRolls(file: Blob, track: Track, signal: AbortSignal) {
  const serial = await readSerial(file, track)
  const step = Math.max(1, Math.round((SPAN * track.timescale) / track.samples[0].duration))
  const samples = track.samples.filter((_, i) => i % step === 0)
  const rolls: Roll[] = []
  let previous: { time: number; attitude: Quaternion } | null = null

  // The packets are far from each other, so they are read one by one.
  for await (const { sample, data } of readData(file, samples, 0)) {
    signal.throwIfAborted()

    const attitude = readAttitude(data, serial)

    if (!attitude) {
      return []
    }

    const time = sample.time / track.timescale

    if (previous) {
      const speed = rollBetween(previous.attitude, attitude) / (time - previous.time)

      rolls.push({ time: (time + previous.time) / 2, speed })
    }

    previous = { time, attitude }
  }

  return rolls
}
