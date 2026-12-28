import { useState } from 'react'

import type { Firmware } from '@/lib/symbols'

const PREFIX = 'osd-editor:'

/** ArduPilot was the first firmware here, so its choices have no name of it. */
export const keyFor = (key: string, firmware: Firmware) =>
  firmware === 'ardupilot' ? key : `${key}-${firmware}`

export function readStored(key: string) {
  try {
    return localStorage.getItem(PREFIX + key)
  } catch {
    return null
  }
}

export function writeStored(key: string, value: string | null) {
  try {
    if (value === null) {
      localStorage.removeItem(PREFIX + key)
    } else {
      localStorage.setItem(PREFIX + key, value)
    }
  } catch {
    // The choice then lasts until the page is closed.
  }
}

/** A choice of the user that is kept in the browser. */
export function useStoredText(key: string) {
  const [value, setValue] = useState(() => readStored(key))

  const change = (next: string | null) => {
    setValue(next)
    writeStored(key, next)
  }

  return [value, change] as const
}

export function useStoredChoice<T extends string>(
  key: string,
  options: readonly { id: T }[],
  initial: T,
) {
  const [value, change] = useStoredText(key)
  const known = options.find(({ id }) => id === value)?.id ?? initial

  return [known, change as (next: T) => void] as const
}
