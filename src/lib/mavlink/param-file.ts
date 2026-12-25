const HEADER_LENGTH = 6
const MAGIC = 0x671b

const TYPES: Record<number, { size: number; read: (view: DataView, at: number) => number }> = {
  1: { size: 1, read: (view, at) => view.getInt8(at) },
  2: { size: 2, read: (view, at) => view.getInt16(at, true) },
  3: { size: 4, read: (view, at) => view.getInt32(at, true) },
  4: { size: 4, read: (view, at) => shorten(view.getFloat32(at, true)) },
}

/** A 32-bit float would show 3.6 as 3.5999999046325684. */
export function shorten(value: number) {
  for (let digits = 1; digits < 9; digits++) {
    const short = Number(value.toPrecision(digits))
    if (Math.fround(short) === value) return short
  }
  return value
}

/**
 * Reads param.pck of ArduPilot, or the beginning of it. A name is stored without the part that it
 * shares with the previous one.
 */
export function readParamFile(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const params = new Map<string, number>()
  if (bytes.length < HEADER_LENGTH || view.getUint16(0, true) !== MAGIC) return { params, count: 0 }

  let name = ''
  let at = HEADER_LENGTH
  while (at + 2 <= bytes.length) {
    // Zeros keep a value from being split between two packets.
    if (bytes[at] === 0) {
      at++
      continue
    }
    const type = TYPES[bytes[at] & 0x0f]
    const shared = bytes[at + 1] & 0x0f
    const valueAt = at + 3 + (bytes[at + 1] >> 4)
    if (!type || valueAt + type.size > bytes.length) break
    name = name.slice(0, shared) + String.fromCharCode(...bytes.subarray(at + 2, valueAt))
    params.set(name, type.read(view, valueAt))
    at = valueAt + type.size
  }
  return { params, count: view.getUint16(2, true) }
}
