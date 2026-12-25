/** Crosshairs are three glyphs wide: 72x36 units with the center at 36, 18. */
export interface CrosshairDrawing {
  lines?: string
  thickness?: number
  /** Path of the filled parts. */
  fill?: string
  /** Radius of the dot in the center. */
  dot?: number
}

export const CROSSHAIRS = {
  cross: { label: 'Cross', lines: 'M19 18H29M43 18H53M36 6V12M36 24V30' },
  diagonal: {
    label: 'Diagonal',
    lines: 'M31 13L26 8M41 13L46 8M31 23L26 28M41 23L46 28M7 18H17M55 18H65',
    dot: 1.8,
  },
  scope: {
    label: 'Scope',
    lines: 'M26 18a10 10 0 1 0 20 0a10 10 0 1 0-20 0M14 18H26M46 18H58M36 3V8M36 28V33',
    dot: 1.8,
  },
  circle: { label: 'Circle', lines: 'M23 18a13 13 0 1 0 26 0a13 13 0 1 0-26 0', dot: 1.8 },
  brackets: {
    label: 'Brackets',
    lines: 'M25 12V7H30M42 7H47V12M25 24V29H30M42 29H47V24',
    dot: 1.8,
  },
  dot: { label: 'Dot', dot: 3 },
  chevron: { label: 'Chevron', lines: 'M27 27L36 18L45 27M7 18H17M55 18H65' },
  wings: { label: 'Wings', lines: 'M8 18H26L31 24L36 18L41 24L46 18H64' },
} satisfies Record<string, CrosshairDrawing & { label: string }>

export type CrosshairId = keyof typeof CROSSHAIRS

export type CrosshairStyle = CrosshairId | CrosshairDrawing

export const DEFAULT_CROSSHAIR: CrosshairId = 'cross'

export const crosshairDrawing = (style: CrosshairStyle): Required<CrosshairDrawing> => ({
  lines: '',
  thickness: 2,
  fill: '',
  dot: 0,
  ...(typeof style === 'string' ? CROSSHAIRS[style] : style),
})
