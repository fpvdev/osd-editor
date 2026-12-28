import type { Size } from '../frame'

const ITERATIONS = 6
/** Every second pixel is enough. */
const STEP = 2
const BORDER = 6
/** Differences in brightness above it come from things that move on their own. */
const OUTLIER = 12
const STABILITY = 1e-3

const KERNEL = [1, 4, 6, 4, 1].map((value) => value / 16)
const REACH = 2

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value))

/** Brightness without fine details, which would be lost between two frames. */
function readImage(pixels: Uint8ClampedArray, { width, height }: Size) {
  const gray = Float32Array.from(
    { length: width * height },
    (_, i) => 0.3 * pixels[i * 4] + 0.6 * pixels[i * 4 + 1] + 0.1 * pixels[i * 4 + 2],
  )

  const blur = (source: Float32Array, stepX: number, stepY: number) =>
    source.map((_, i) => {
      const x = i % width
      const y = (i - x) / width

      return KERNEL.reduce((sum, weight, k) => {
        const row = clamp(y + (k - REACH) * stepY, height - 1)
        const column = clamp(x + (k - REACH) * stepX, width - 1)

        return sum + weight * source[row * width + column]
      }, 0)
    })

  return blur(blur(gray, 1, 0), 0, 1)
}

/** Solves linear equations. Both arguments are changed. */
function solve(matrix: number[][], values: number[]) {
  const size = values.length

  for (let i = 0; i < size; i++) {
    for (let row = 0; row < size; row++) {
      if (row === i) {
        continue
      }

      const factor = matrix[row][i] / matrix[i][i]

      for (let column = i; column < size; column++) {
        matrix[row][column] -= factor * matrix[i][column]
      }

      values[row] -= factor * values[i]
    }
  }

  return values.map((value, i) => value / matrix[i][i])
}

/** Finds by which angle the second image is turned, together with its shift and zoom. */
function findRotation(before: Float32Array, after: Float32Array, { width, height }: Size) {
  /** Between four pixels. */
  const sample = (x: number, y: number) => {
    const left = Math.floor(x)
    const top = Math.floor(y)
    const partX = x - left
    const partY = y - top
    const i = top * width + left

    return (
      (after[i] * (1 - partX) + after[i + 1] * partX) * (1 - partY) +
      (after[i + width] * (1 - partX) + after[i + width + 1] * partX) * partY
    )
  }

  let motion = [0, 0, 0, 0]

  for (let iteration = 0; iteration < ITERATIONS; iteration++) {
    const [shiftX, shiftY, turn, zoom] = motion
    const matrix = motion.map((_, i) => motion.map((_, k) => (i === k ? STABILITY : 0)))
    const values = [0, 0, 0, 0]

    for (let row = BORDER; row < height - BORDER; row += STEP) {
      for (let column = BORDER; column < width - BORDER; column += STEP) {
        const x = column - width / 2
        const y = row - height / 2
        const movedX = column + shiftX - turn * y + zoom * x
        const movedY = row + shiftY + turn * x + zoom * y

        if (movedX < 2 || movedY < 2 || movedX > width - 4 || movedY > height - 4) {
          continue
        }

        const slopeX = (sample(movedX + 1, movedY) - sample(movedX - 1, movedY)) / 2
        const slopeY = (sample(movedX, movedY + 1) - sample(movedX, movedY - 1)) / 2
        const difference = before[row * width + column] - sample(movedX, movedY)
        const weight = 1 / (1 + (difference / OUTLIER) ** 2)
        const slopes = [slopeX, slopeY, slopeY * x - slopeX * y, slopeX * x + slopeY * y]

        for (let i = 0; i < slopes.length; i++) {
          values[i] += weight * slopes[i] * difference

          for (let k = 0; k < slopes.length; k++) {
            matrix[i][k] += weight * slopes[i] * slopes[k]
          }
        }
      }
    }

    const change = solve(matrix, values)

    motion = motion.map((value, i) => value + change[i])
  }

  return motion[2]
}

/** Measures how the camera turns from image to image, in radians. A turn to the right is positive. */
export function createRotationMeter(size: Size) {
  let previous: Float32Array | null = null

  return (pixels: Uint8ClampedArray) => {
    const image = readImage(pixels, size)
    const rotation = previous && -findRotation(previous, image, size)

    previous = image

    return rotation
  }
}
