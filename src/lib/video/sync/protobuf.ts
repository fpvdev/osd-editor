/** The lowest 7 bits of every byte are a part of the number, and the highest one tells to go on. */
function readNumber(bytes: Uint8Array, start: number) {
  let value = 0
  let at = start

  for (let scale = 1; at < bytes.length; scale *= 128) {
    const byte = bytes[at++]

    value += (byte & 127) * scale

    if (byte < 128) {
      break
    }
  }

  return { value, end: at }
}

const NUMBER = 0
const BYTES = 2
const FIXED_SIZES: Record<number, number> = { 1: 8, 5: 4 }

/** Finds a message, a text or a list inside of Protocol Buffers by the numbers of the fields. */
export function findField(bytes: Uint8Array, [id, ...rest]: number[]): Uint8Array | null {
  let at = 0

  while (at < bytes.length) {
    const key = readNumber(bytes, at)
    const type = key.value & 7
    const next = readNumber(bytes, key.end)

    if (type === BYTES) {
      at = next.end + next.value

      if (key.value >>> 3 === id) {
        const content = bytes.subarray(next.end, at)

        return rest.length > 0 ? findField(content, rest) : content
      }
    } else if (type === NUMBER) {
      at = next.end
    } else if (type in FIXED_SIZES) {
      at = key.end + FIXED_SIZES[type]
    } else {
      return null
    }
  }

  return null
}

export function readNumbers(bytes: Uint8Array) {
  const numbers: number[] = []
  let at = 0

  while (at < bytes.length) {
    const { value, end } = readNumber(bytes, at)

    numbers.push(value)
    at = end
  }

  return numbers
}
