const ALPHABET = '23456789CFGHJMPQRVWX'
const DEGREE = 1e7
const PAIR_DIGITS = 10
const SEPARATOR_POSITION = 8

/** A cell of the last pair is divided into this grid, and so is each cell of the grid itself. */
const GRID = { columns: 4, rows: 5 }

/** Encodes a place given in ten millionths of a degree. */
export function encodePlusCode(latitude: number, longitude: number, digits: number) {
  let y = Math.min(Math.max(latitude + 90 * DEGREE, 0), 180 * DEGREE - 1)
  let x = (((longitude + 180 * DEGREE) % (360 * DEGREE)) + 360 * DEGREE) % (360 * DEGREE)
  let height = 20 * DEGREE
  let width = 20 * DEGREE
  let code = ''

  while (code.length < PAIR_DIGITS) {
    code += ALPHABET[Math.trunc(y / height)] + ALPHABET[Math.trunc(x / width)]
    y %= height
    x %= width
    height /= 20
    width /= 20
  }

  height *= 20
  width *= 20

  while (code.length < digits) {
    height = Math.trunc(height / GRID.rows)
    width = Math.trunc(width / GRID.columns)
    const digit = ALPHABET[Math.trunc(y / height) * GRID.columns + Math.trunc(x / width)]

    // INAV rounds the grid, so the last cells have no digit.
    if (!digit) {
      break
    }

    code += digit
    y %= height
    x %= width
  }

  return `${code.slice(0, SEPARATOR_POSITION)}+${code.slice(SEPARATOR_POSITION)}`
}
