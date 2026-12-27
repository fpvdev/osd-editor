import type { SyntheticEvent } from 'react'

/** Radix moves the focus from code after a click, and browsers show the keyboard outline for that. */
export const focusWithoutOutline = (event: SyntheticEvent<HTMLElement>) =>
  event.currentTarget.focus({ focusVisible: false })
