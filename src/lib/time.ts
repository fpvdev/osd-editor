/** For example 1:05:03.2, without the hours when there are none. */
export function formatTime(seconds: number, digits = 0) {
  const unit = 10 ** digits
  const total = Math.floor(seconds * unit + 1e-6) / unit
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor(total / 60) % 60
  const rest = (total % 60).toFixed(digits).padStart(digits > 0 ? digits + 3 : 2, '0')

  return hours > 0 ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`
}

/** Reads 65, 1:05 or 1:05.5. Returns null for other texts. */
export function parseTime(text: string) {
  const parts = text.trim().replace(',', '.').split(':')

  if (parts.length > 3 || parts.some((part) => !/^\d+(\.\d*)?$/.test(part))) {
    return null
  }

  return parts.reduce((total, part) => total * 60 + Number(part), 0)
}
