/** Reads the numbers of a blackbox log, which are packed in several ways. */

const signExtend = (value: number, bits: number) => (value << (32 - bits)) >> (32 - bits)

export const ENCODING = {
  signed: 0,
  unsigned: 1,
  negative14: 3,
  eightSigned: 6,
  threeTagged: 7,
  fourTagged: 8,
  none: 9,
  threeVariable: 10,
}

/** How many fields in a row are packed together. */
export const GROUP_SIZES: Record<number, number> = {
  [ENCODING.eightSigned]: 8,
  [ENCODING.threeTagged]: 3,
  [ENCODING.fourTagged]: 4,
  [ENCODING.threeVariable]: 3,
}

export interface Stream {
  position: () => number
  moveTo: (position: number) => void
  /** Whether more was read than there is. */
  isOver: () => boolean
  readByte: () => number
  readUnsigned: () => number
  readSigned: () => number
  /** Reads fields that are packed together. */
  readGroup: (encoding: number, count: number) => number[]
}

export function createStream(bytes: Uint8Array, end: number): Stream {
  let at = 0

  const readByte = () => {
    const byte = at < end ? bytes[at] : 0

    at++

    return byte
  }

  const readUnsigned = () => {
    let value = 0

    for (let shift = 0; shift < 35; shift += 7) {
      const byte = readByte()

      value |= (byte & 0x7f) << shift

      if (byte < 0x80) {
        return value >>> 0
      }
    }

    return 0
  }

  const readSigned = () => {
    const value = readUnsigned()

    return (value >>> 1) ^ -(value & 1)
  }

  const readLittleEndian = (size: number) => {
    let value = 0

    for (let i = 0; i < size; i++) {
      value |= readByte() << (8 * i)
    }

    return signExtend(value, 8 * size)
  }

  /** A field is there only when its bit is set. */
  const readEight = (count: number) => {
    if (count === 1) {
      return [readSigned()]
    }

    const header = readByte()

    return Array.from({ length: count }, (_, i) => ((header >> i) & 1 ? readSigned() : 0))
  }

  const readBySizes = (sizes: number) =>
    [0, 1, 2].map((i) => readLittleEndian(((sizes >> (2 * i)) & 3) + 1))

  const readThree = () => {
    const lead = readByte()

    switch (lead >> 6) {
      case 0:
        return [signExtend(lead >> 4, 2), signExtend(lead >> 2, 2), signExtend(lead, 2)]
      case 1: {
        const next = readByte()

        return [signExtend(lead, 4), signExtend(next >> 4, 4), signExtend(next, 4)]
      }
      case 2:
        return [signExtend(lead, 6), signExtend(readByte(), 6), signExtend(readByte(), 6)]
      default:
        return readBySizes(lead)
    }
  }

  const readThreeVariable = () => {
    const lead = readByte()

    switch (lead >> 6) {
      case 0:
        return [signExtend(lead >> 4, 2), signExtend(lead >> 2, 2), signExtend(lead, 2)]
      case 1: {
        const both = (lead << 8) | readByte()

        return [signExtend(both >> 9, 5), signExtend(both >> 4, 5), signExtend(both, 4)]
      }
      case 2: {
        const all = (lead << 16) | (readByte() << 8) | readByte()

        return [signExtend(all >> 14, 8), signExtend(all >> 7, 7), signExtend(all, 7)]
      }
      default:
        return readBySizes(lead)
    }
  }

  /** The numbers take 0, 4, 8 or 16 bits and are not aligned to bytes. */
  const readFour = () => {
    const sizes = readByte()
    let rest = 0
    let hasRest = false

    const readHalf = () => {
      if (!hasRest) {
        rest = readByte()
      }

      hasRest = !hasRest

      return hasRest ? rest >> 4 : rest & 0xf
    }

    return [0, 1, 2, 3].map((i) => {
      const halves = [0, 1, 2, 4][(sizes >> (2 * i)) & 3]
      let value = 0

      for (let k = 0; k < halves; k++) {
        value = (value << 4) | readHalf()
      }

      return halves > 0 ? signExtend(value, 4 * halves) : 0
    })
  }

  const readGroup = (encoding: number, count: number) => {
    switch (encoding) {
      case ENCODING.signed:
        return [readSigned()]
      case ENCODING.unsigned:
        return [readUnsigned()]
      case ENCODING.negative14:
        return [-signExtend(readUnsigned(), 14)]
      case ENCODING.eightSigned:
        return readEight(count)
      case ENCODING.threeTagged:
        return readThree()
      case ENCODING.fourTagged:
        return readFour()
      case ENCODING.threeVariable:
        return readThreeVariable()
      default:
        return [0]
    }
  }

  return {
    position: () => at,
    moveTo: (position) => {
      at = position
    },
    isOver: () => at > end,
    readByte,
    readUnsigned,
    readSigned,
    readGroup,
  }
}
