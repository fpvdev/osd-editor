/** Small seeded generator, so that the reference changes only together with the firmware. */
function createGenerator(seed: number) {
  let state = seed

  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), state | 1)

    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)

    return ((value ^ (value >>> 14)) >>> 0) / 2 ** 32
  }
}

export function createRandom(seed: number) {
  const random = createGenerator(seed)
  const real = (low: number, high: number) => Number((low + random() * (high - low)).toPrecision(6))
  const whole = (low: number, high: number) => Math.floor(low + random() * (high - low + 1))
  const pick = <T>(items: T[]) => items[whole(0, items.length - 1)]

  const twoDigits = (low: number, high: number) => String(whole(low, high)).padStart(2, '0')

  return {
    /** Without a time zone, so that the clock shows the same everywhere. */
    localDate: () => {
      const [month, day] = [twoDigits(1, 12), twoDigits(1, 28)]

      return `2026-${month}-${day}T${twoDigits(0, 23)}:${twoDigits(0, 59)}:${twoDigits(0, 59)}`
    },
    real,
    whole,
    pick,
    flag: (chance = 0.85) => (random() < chance ? 1 : 0),
    /** Mostly small, sometimes large, so that every rounding is used. */
    wide: (...limits: number[]) => real(0, pick(limits)),
  }
}
