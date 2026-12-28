import { BitWriter, putCode } from './bits'

const BLOCK = 64
/** Pixels in a row of a macroblock. */
export const MACROBLOCK = 16

const SCAN = [
  0, 1, 8, 9, 2, 3, 10, 11, 16, 17, 24, 25, 18, 19, 26, 27, 4, 5, 12, 20, 13, 6, 7, 14, 21, 28, 29,
  22, 15, 23, 30, 31, 32, 33, 40, 48, 41, 34, 35, 42, 49, 56, 57, 50, 43, 36, 37, 44, 51, 58, 59,
  52, 45, 38, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63,
]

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

const COSINES = Float64Array.from({ length: BLOCK }, (_, i) => {
  const frequency = i >> 3
  const scale = frequency === 0 ? Math.SQRT1_2 / 2 : 0.5

  return scale * Math.cos(((2 * (i & 7) + 1) * frequency * Math.PI) / 16)
})

const rows = new Float64Array(BLOCK)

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

/** Turns 8 × 8 pixels into frequencies and rounds them. */
function transform(
  plane: Float32Array,
  start: number,
  stride: number,
  target: Int32Array,
  at: number,
) {
  if (isPlain(plane, start, stride)) {
    target.fill(0, at, at + BLOCK)
    target[at] = Math.round((8 * plane[start]) / QUANTIZER)

    return
  }

  for (let y = 0; y < 8; y++) {
    for (let u = 0; u < 8; u++) {
      let sum = 0

      for (let x = 0; x < 8; x++) {
        sum += COSINES[u * 8 + x] * plane[start + y * stride + x]
      }

      rows[y * 8 + u] = sum
    }
  }

  for (let v = 0; v < 8; v++) {
    for (let u = 0; u < 8; u++) {
      let sum = 0

      for (let y = 0; y < 8; y++) {
        sum += COSINES[v * 8 + y] * rows[y * 8 + u]
      }

      target[at + v * 8 + u] = Math.round(sum / QUANTIZER)
    }
  }
}

/** Puts the sign into the lowest bit. */
const foldSign = (value: number) => (value < 0 ? -2 * value - 1 : 2 * value)

/** The averages of the blocks are written as differences from the previous block. */
function putAverages(bits: BitWriter, blocks: Int32Array, count: number) {
  let previous = blocks[0]
  let codebook = START_DC
  let isFalling = false

  putCode(bits, FIRST_DC_CODEBOOK, foldSign(previous))

  for (let block = 1; block < count; block++) {
    const difference = blocks[block * BLOCK] - previous
    const code = foldSign(isFalling ? -difference : difference)

    putCode(bits, DC_CODEBOOKS[codebook], code)
    codebook = Math.min(code, DC_CODEBOOKS.length - 1)
    isFalling = difference < 0
    previous += difference
  }
}

/** The other frequencies are written as runs of zeros and the levels between them. */
function putDetails(bits: BitWriter, blocks: Int32Array, count: number) {
  let previousRun = START_RUN
  let previousLevel = START_LEVEL
  let run = 0

  for (let i = 1; i < BLOCK; i++) {
    for (let block = 0; block < count; block++) {
      const level = blocks[block * BLOCK + SCAN[i]]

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

      transform(plane, y * stride + left, stride, blocks, block * BLOCK)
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
