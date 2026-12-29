import { BitWriter, putCode } from './bits'

const BLOCK = 64
/** Pixels in a row of a macroblock. */
export const MACROBLOCK = 16

const SCAN = [
  0, 1, 8, 9, 2, 3, 10, 11, 16, 17, 24, 25, 18, 19, 26, 27, 4, 5, 12, 20, 13, 6, 7, 14, 21, 28, 29,
  22, 15, 23, 30, 31, 32, 33, 40, 48, 41, 34, 35, 42, 49, 56, 57, 50, 43, 36, 37, 44, 51, 58, 59,
  52, 45, 38, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
]

/** The same places when rows and columns are swapped. */
const TURNED_SCAN = SCAN.map((place) => (place % 8) * 8 + Math.floor(place / 8))

const FIRST_DC_CODEBOOK = 0xb8
const DC_CODEBOOKS = [0x04, 0x28, 0x28, 0x4d, 0x4d, 0x70, 0x70]
const START_DC = 5

const RUN_CODEBOOKS = [
  0x06, 0x06, 0x05, 0x05, 0x04, 0x29, 0x29, 0x29, 0x29, 0x28, 0x28, 0x28, 0x28, 0x28, 0x28, 0x4c,
]

const LEVEL_CODEBOOKS = [0x04, 0x0a, 0x05, 0x06, 0x04, 0x28, 0x28, 0x28, 0x28, 0x4c]
const START_RUN = 4
const START_LEVEL = 2

const ALPHA_BITS = 8
const ALPHA_MASK = 0xff
const SMALL_ALPHA_BITS = 3
const LARGEST_SMALL_ALPHA = 8
/** Moves the sign of a number with the bits of alpha to where numbers have it. */
const ALPHA_SHIFT = 32 - ALPHA_BITS
const SHORT_RUN = 16

/** The step between the values that are kept. Smaller steps are finer and need more space. */
const QUANTIZER = 16

/** Where the four blocks of a macroblock are. Colors go down first, unlike the brightness. */
const LUMA_BLOCKS = [
  [0, 0],
  [8, 0],
  [0, 8],
  [8, 8],
]

const COLOR_BLOCKS = [
  [0, 0],
  [0, 8],
  [8, 0],
  [8, 8],
]

/** Half of the cosines of 1/16, 2/16 and so on of a half turn. */
const [C1, C2, C3, C4, C5, C6, C7] = Array.from(
  { length: 7 },
  (_, i) => Math.cos(((i + 1) * Math.PI) / 16) / 2,
)

const rows = new Float64Array(BLOCK)
const frequencies = new Float64Array(BLOCK)

/**
 * Turns 8 numbers into frequencies. The ends of a cosine are the same or opposite, so the numbers
 * are joined in pairs first, which saves most of the multiplications.
 */
function transformLine(
  source: Float32Array | Float64Array,
  from: number,
  step: number,
  target: Float64Array,
  to: number,
) {
  const first = source[from]
  const second = source[from + step]
  const third = source[from + 2 * step]
  const fourth = source[from + 3 * step]
  const fifth = source[from + 4 * step]
  const sixth = source[from + 5 * step]
  const seventh = source[from + 6 * step]
  const eighth = source[from + 7 * step]

  const sum0 = first + eighth
  const sum1 = second + seventh
  const sum2 = third + sixth
  const sum3 = fourth + fifth
  const gap0 = first - eighth
  const gap1 = second - seventh
  const gap2 = third - sixth
  const gap3 = fourth - fifth

  target[to] = C4 * (sum0 + sum1 + sum2 + sum3)
  target[to + 1] = C1 * gap0 + C3 * gap1 + C5 * gap2 + C7 * gap3
  target[to + 2] = C2 * (sum0 - sum3) + C6 * (sum1 - sum2)
  target[to + 3] = C3 * gap0 - C7 * gap1 - C1 * gap2 - C5 * gap3
  target[to + 4] = C4 * (sum0 - sum1 - sum2 + sum3)
  target[to + 5] = C5 * gap0 - C1 * gap1 + C7 * gap2 + C3 * gap3
  target[to + 6] = C6 * (sum0 - sum3) - C2 * (sum1 - sum2)
  target[to + 7] = C7 * gap0 - C5 * gap1 + C3 * gap2 - C1 * gap3
}

function isPlain(plane: Float32Array, start: number, stride: number) {
  for (let y = 0; y < 8; y++) {
    for (let x = 0; x < 8; x++) {
      if (plane[start + y * stride + x] !== plane[start]) {
        return false
      }
    }
  }

  return true
}

/**
 * Turns 8 × 8 pixels into frequencies and rounds them. In the slice the same frequency of all
 * blocks is together.
 */
function transform(
  plane: Float32Array,
  start: number,
  stride: number,
  slice: Int32Array,
  block: number,
  count: number,
) {
  if (isPlain(plane, start, stride)) {
    slice[block] = Math.round((8 * plane[start]) / QUANTIZER)

    for (let i = 1; i < BLOCK; i++) {
      slice[i * count + block] = 0
    }

    return
  }

  for (let y = 0; y < 8; y++) {
    transformLine(plane, start + y * stride, 1, rows, y * 8)
  }

  // The columns come out as rows.
  for (let x = 0; x < 8; x++) {
    transformLine(rows, x, 8, frequencies, x * 8)
  }

  for (let i = 0; i < BLOCK; i++) {
    slice[i * count + block] = Math.round(frequencies[TURNED_SCAN[i]] / QUANTIZER)
  }
}

/** Puts the sign into the lowest bit. */
const foldSign = (value: number) => (value < 0 ? -2 * value - 1 : 2 * value)

/** The averages of the blocks are written as differences from the previous block. */
function putAverages(bits: BitWriter, slice: Int32Array, count: number) {
  let previous = slice[0]
  let codebook = START_DC
  let isFalling = false

  putCode(bits, FIRST_DC_CODEBOOK, foldSign(previous))

  for (let block = 1; block < count; block++) {
    const difference = slice[block] - previous
    const code = foldSign(isFalling ? -difference : difference)

    putCode(bits, DC_CODEBOOKS[codebook], code)
    codebook = Math.min(code, DC_CODEBOOKS.length - 1)
    isFalling = difference < 0
    previous += difference
  }
}

/** The other frequencies are written as runs of zeros and the levels between them. */
function putDetails(bits: BitWriter, slice: Int32Array, count: number) {
  let previousRun = START_RUN
  let previousLevel = START_LEVEL
  let run = 0

  for (let i = count; i < slice.length; i++) {
    const level = slice[i]

    if (level === 0) {
      run++
      continue
    }

    const size = Math.abs(level)

    putCode(bits, RUN_CODEBOOKS[previousRun], run)
    putCode(bits, LEVEL_CODEBOOKS[previousLevel], size - 1)
    bits.put(level < 0 ? 1 : 0, 1)

    previousRun = Math.min(run, RUN_CODEBOOKS.length - 1)
    previousLevel = Math.min(size, LEVEL_CODEBOOKS.length - 1)
    run = 0
  }
}

function putAlphaChange(bits: BitWriter, value: number, previous: number) {
  // The difference goes round, so that the way from the end to the beginning is short.
  const difference = ((value - previous) << ALPHA_SHIFT) >> ALPHA_SHIFT
  const size = Math.abs(difference)

  if (size === 0 || size > LARGEST_SMALL_ALPHA) {
    bits.put(1, 1)
    bits.put(difference & ALPHA_MASK, ALPHA_BITS)

    return
  }

  bits.put(0, 1)
  bits.put(size - 1, SMALL_ALPHA_BITS)
  bits.put(difference < 0 ? 1 : 0, 1)
}

function putAlphaRun(bits: BitWriter, run: number) {
  if (run === 0) {
    bits.put(1, 1)

    return
  }

  bits.put(0, 1)
  bits.put(run, run < SHORT_RUN ? 4 : 15)
}

/** Alpha has no losses. */
function putAlpha(bits: BitWriter, alpha: Uint8Array) {
  let previous = alpha[0]
  let run = 0

  putAlphaChange(bits, previous, ALPHA_MASK)

  for (let i = 1; i < alpha.length; i++) {
    if (alpha[i] === previous) {
      run++
      continue
    }

    putAlphaRun(bits, run)
    putAlphaChange(bits, alpha[i], previous)
    previous = alpha[i]
    run = 0
  }

  putAlphaRun(bits, run)
}

/** The pixels of a slice, which is a row of macroblocks. */
export interface SlicePixels {
  macroblocks: number
  /** Brightness, blue and red from -512 to 511. */
  planes: Float32Array[]
  alpha: Uint8Array
}

const bits = new BitWriter()

export function encodeSlice({ macroblocks, planes, alpha }: SlicePixels) {
  const stride = macroblocks * MACROBLOCK
  const count = macroblocks * LUMA_BLOCKS.length
  const blocks = new Int32Array(count * BLOCK)

  const colors = planes.map((plane, i) => {
    const places = i === 0 ? LUMA_BLOCKS : COLOR_BLOCKS

    for (let block = 0; block < count; block++) {
      const [x, y] = places[block % places.length]
      const left = Math.floor(block / places.length) * MACROBLOCK + x

      transform(plane, y * stride + left, stride, blocks, block, count)
    }

    putAverages(bits, blocks, count)
    putDetails(bits, blocks, count)

    return bits.finish()
  })

  putAlpha(bits, alpha)

  const parts = [...colors, bits.finish()]
  const header = 2 + colors.length * 2
  const slice = new Uint8Array(parts.reduce((sum, { length }) => sum + length, header))
  const view = new DataView(slice.buffer)

  // The size of the header is in bits. The size of the last part follows from the others.
  slice[0] = header << 3
  slice[1] = QUANTIZER
  colors.forEach(({ length }, i) => view.setUint16(2 + i * 2, length))

  let at = header

  for (const part of parts) {
    slice.set(part, at)
    at += part.length
  }

  return slice
}
