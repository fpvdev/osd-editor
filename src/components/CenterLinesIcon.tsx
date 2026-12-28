import { createLucideIcon } from 'lucide-react'

/** The corners of a screen with two lines through its center. */
export const CenterLinesIcon = createLucideIcon('center-lines', [
  ['path', { d: 'M12 3v18', key: 'vertical' }],
  ['path', { d: 'M3 12h18', key: 'horizontal' }],
  ['path', { d: 'M3 7V5a2 2 0 0 1 2-2h2', key: 'top-left' }],
  ['path', { d: 'M17 3h2a2 2 0 0 1 2 2v2', key: 'top-right' }],
  ['path', { d: 'M21 17v2a2 2 0 0 1-2 2h-2', key: 'bottom-right' }],
  ['path', { d: 'M7 21H5a2 2 0 0 1-2-2v-2', key: 'bottom-left' }],
])
