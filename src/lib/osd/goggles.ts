import { createDisplay } from './display'

const SMALL_CELL = { cellWidth: 32, cellHeight: 48 }

export const SD = createDisplay({ columns: 30, rows: 16, cellWidth: 45, cellHeight: 67.5 })
export const HD_50 = createDisplay({ columns: 50, rows: 18 })
export const HD_60 = createDisplay({ columns: 60, rows: 22, ...SMALL_CELL })

/** From hdzero-vtx and hdzero-goggle. */
export const HDZERO_PLACE = { columns: 50, rows: 18, left: 30, top: 60 }

/** From msp-osd, which draws on a picture of 1440 × 810. */
export const WTFOS_50 = createDisplay({
  columns: 50,
  rows: 18,
  left: 160,
  top: 80 / 0.75,
  ...SMALL_CELL,
})

export const WTFOS_60 = createDisplay({ columns: 60, rows: 22, left: 0, top: 0, ...SMALL_CELL })

/** Shown while the goggles do not support what the layout is made for. */
export const FALLBACK_DISPLAY = HD_50
