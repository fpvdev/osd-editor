import { clamp } from '../osd/firmware'

import { formatNumber } from './format'
import type { Readings } from './readings'
import type { Settings } from './settings'

/** Whole digits and decimals of the numbers, by the type of the part. */
const NUMBERS = [
  ...[1, 2, 3, 4, 5].map((whole) => ({ whole, decimals: 0 })),
  { whole: 1, decimals: 1 },
  { whole: 1, decimals: 2 },
  { whole: 2, decimals: 1 },
  { whole: 2, decimals: 2 },
  { whole: 3, decimals: 1 },
  { whole: 3, decimals: 2 },
  { whole: 4, decimals: 1 },
]

const TEXT = 1
const ICON = 2
const VARIABLE_ICON = 3
const CONDITION_ICON = 4
const VARIABLE_NUMBER = 5
const CONDITION_NUMBER = VARIABLE_NUMBER + NUMBERS.length
const END = CONDITION_NUMBER + NUMBERS.length

const ALWAYS = 0

function drawNumber(value: number, index: number, settings: Settings) {
  const { whole, decimals } = NUMBERS[index]
  const digits = whole + decimals
  const limit = 10 ** digits - 1
  const hundredths = clamp(value, -limit, limit) * 10 ** (2 - decimals)

  return formatNumber(hundredths, { length: digits + 1, decimals, scale: 1 }, settings).text
}

/** The texts, icons and numbers that the user has put together. */
export const drawCustomElement =
  (index: number) =>
  ({ variables, conditions }: Readings, settings: Settings) => {
    const element = settings.customElements[index]

    if (!element) {
      return ''
    }

    const { parts, visibility, text } = element
    const values = visibility.type === 1 ? variables : conditions

    if (visibility.type !== ALWAYS && !values[visibility.value]) {
      return ''
    }

    const drawn = parts
      .map(({ type, value }) => {
        if (type === TEXT) {
          return text.toUpperCase()
        }

        if (type === ICON) {
          return String.fromCharCode(value & 0xff)
        }

        if (type === VARIABLE_ICON) {
          return String.fromCharCode((variables[value] ?? 0) & 0xff)
        }

        if (type === CONDITION_ICON) {
          return String.fromCharCode(clamp(conditions[value] ?? 0, 1, 255))
        }

        if (type >= VARIABLE_NUMBER && type < CONDITION_NUMBER) {
          return drawNumber(variables[value] ?? 0, type - VARIABLE_NUMBER, settings)
        }

        if (type >= CONDITION_NUMBER && type < END) {
          return drawNumber(conditions[value] ?? 0, type - CONDITION_NUMBER, settings)
        }

        return ''
      })
      .join('')

    // An icon without a number ends the text in INAV.
    return drawn.split('\0')[0]
  }
