export const withoutExtension = (name: string) => name.replace(/\.\w+$/, '')

/** Puts "video 9" before "video 10". */
export const compareNames = (a: string, b: string) =>
  a.localeCompare(b, undefined, { numeric: true })
