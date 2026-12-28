export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value))

/** For styles. */
export const percentOf = (part: number, whole: number) => `${(part / whole) * 100}%`
