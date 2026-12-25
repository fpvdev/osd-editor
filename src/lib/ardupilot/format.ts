/*
 * Prints text the way ArduPilot does, with its rounding.
 * Ported from print_vprintf.cpp and ftoa_engine.cpp of ArduPilot, which come from avr-libc.
 *
 * Copyright (c) 2002, Alexander Popov
 * Copyright (c) 2002, 2004, 2005, Joerg Wunsch
 * Copyright (c) 2005, Helmut Wallner
 * Copyright (c) 2007, Dmitry Xmelkov
 * All rights reserved.
 *
 * Redistribution and use in source and binary forms, with or without modification, are permitted
 * provided that the following conditions are met:
 *
 * - Redistributions of source code must retain the above copyright notice, this list of conditions
 *   and the following disclaimer.
 * - Redistributions in binary form must reproduce the above copyright notice, this list of
 *   conditions and the following disclaimer in the documentation and/or other materials provided
 *   with the distribution.
 * - Neither the name of the copyright holders nor the names of contributors may be used to endorse
 *   or promote products derived from this software without specific prior written permission.
 *
 * THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS "AS IS" AND ANY EXPRESS OR
 * IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND
 * FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT OWNER OR
 * CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL
 * DAMAGES (INCLUDING, BUT NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
 * DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY THEORY OF LIABILITY, WHETHER
 * IN CONTRACT, STRICT LIABILITY, OR TORT (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT
 * OF THE USE OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
 */

const EXPONENTS = [
  -36, -33, -31, -29, -26, -24, -21, -19, -17, -14, -12, -9, -7, -4, -2, 0, 3, 5, 8, 10, 12, 15, 17,
  20, 22, 24, 27, 29, 32, 34, 36, 39,
]

const FACTORS = [
  2295887404n,
  587747175n,
  1504632769n,
  3851859889n,
  986076132n,
  2524354897n,
  646234854n,
  1654361225n,
  4235164736n,
  1084202172n,
  2775557562n,
  710542736n,
  1818989404n,
  465661287n,
  1192092896n,
  3051757813n,
  781250000n,
  2000000000n,
  512000000n,
  1310720000n,
  3355443200n,
  858993459n,
  2199023256n,
  562949953n,
  1441151881n,
  3689348815n,
  944473297n,
  2417851639n,
  618970020n,
  1584563250n,
  4056481921n,
  1038459372n,
]

const MAX_DIGITS = 7
const MAX_FIXED = 9999999

interface Digits {
  isNegative: boolean
  /** Decimal exponent of the first digit. */
  exponent: number
  digits: number[]
  /** Rounding up added a digit in front. */
  hasCarry: boolean
}

/** Keeps `places` digits after the decimal point, or after the first digit when `isScientific`. */
function toDigits(value: number, places: number, isScientific = false): Digits {
  const bits = new Uint32Array(new Float32Array([value]).buffer)[0]
  const isNegative = bits >>> 31 === 1
  let binaryExponent = (bits >>> 23) & 0xff
  let fraction = bits & 0x7fffff

  if (binaryExponent === 0) {
    if (fraction === 0) {
      return { isNegative, exponent: 0, digits: Array(MAX_DIGITS + 1).fill(0), hasCarry: false }
    }

    binaryExponent = 1
  } else {
    fraction |= 1 << 23
  }

  const step = binaryExponent >> 3
  let exponent = EXPONENTS[step]
  let rest = Number((BigInt(fraction) * FACTORS[step]) >> BigInt(15 - (binaryExponent & 7)))
  let unit = 1e14
  let precision = MAX_DIGITS
  let hasCarry = false
  const digits: number[] = []

  const roundUp = () => {
    for (let i = digits.length - 1; i >= 0; i--) {
      digits[i]++

      if (digits[i] < 10) {
        return
      }

      if (i === 0) {
        digits[0] = 1
        exponent++
        hasCarry = true
      } else {
        digits[i] = 0
      }
    }
  }

  while (digits.length < precision) {
    if (unit === 0) {
      break
    }

    let digit = 0

    for (;;) {
      digit = Math.floor(rest / unit)
      rest -= digit * unit
      unit = Math.floor(unit / 10)

      if (digits.length > 0) {
        break
      }

      if (digit === 0) {
        exponent--
        continue
      }

      precision = isScientific
        ? places + 1
        : Math.min(precision, places + Math.max(1, exponent + 1))

      break
    }

    if (digit > 9) {
      digits.push(9)
      digits.fill(9)
      roundUp()

      return { isNegative, exponent, digits, hasCarry }
    }

    digits.push(digit)
  }

  if (rest >= (unit * 10) / 2) {
    roundUp()
  }

  return { isNegative, exponent, digits, hasCarry }
}

interface Spec {
  isZeroFilled: boolean
  hasSpace: boolean
  width: number
}

function pad(text: string, sign: string, { isZeroFilled, width }: Spec) {
  return isZeroFilled
    ? sign + text.padStart(width - sign.length, '0')
    : (sign + text).padStart(width)
}

function signOf(isNegative: boolean, { hasSpace }: Spec) {
  if (isNegative) {
    return '-'
  }

  return hasSpace ? ' ' : ''
}

function formatScientific(value: number, places: number, spec: Spec) {
  const { isNegative, exponent, digits } = toDigits(value, places, true)
  const fraction = places > 0 ? `.${digits.slice(1).join('')}` : ''
  const text = `${digits[0]}${fraction}e+${String(exponent).padStart(2, '0')}`

  return pad(text, signOf(isNegative, spec), spec)
}

function formatFloat(value: number, places: number, spec: Spec) {
  if (Math.abs(value) > MAX_FIXED) {
    return formatScientific(value, places, spec)
  }

  const { isNegative, exponent, digits, hasCarry } = toDigits(value, places)
  const isRoundedToOne = hasCarry && digits[0] === 1
  const count = Math.min(8, Math.max(1, places + 1 + exponent - (isRoundedToOne ? 1 : 0)))
  const isUp = digits[0] > 5 || (digits[0] === 5 && !hasCarry)

  let text = ''

  for (let position = Math.max(0, exponent); position >= -places; position--) {
    const isLast = position === -places
    const isKept = position <= exponent && position > exponent - count
    let digit: number | undefined = isKept ? digits[exponent - position] : 0

    if (position === -1) {
      text += '.'
    }

    if (isLast && position - 1 === exponent && isUp) {
      digit = 1
    }

    if (digit === undefined) {
      break
    }

    text += digit
  }

  return pad(text, signOf(isNegative, spec), spec)
}

const PATTERN = /%([ 0]*)(\d*)(?:\.(\d+))?([cdfsu])/g

/** Supports only what the OSD code of ArduPilot uses. Every character of the result is one byte. */
export function format(pattern: string, args: (number | string)[]): string {
  let next = 0

  return pattern.replace(
    PATTERN,
    (_, flags: string, width: string, places: string, type: string) => {
      const value = args[next++]

      const spec = {
        isZeroFilled: flags.includes('0'),
        hasSpace: flags.includes(' '),
        width: Number(width),
      }

      if (typeof value === 'string') {
        return value.padStart(spec.width)
      }

      if (type === 'c') {
        return String.fromCharCode(value & 0xff)
      }

      if (type === 'f') {
        return formatFloat(value, Number(places), spec)
      }

      return pad(String(Math.abs(value)), value < 0 ? '-' : '', spec)
    },
  )
}
