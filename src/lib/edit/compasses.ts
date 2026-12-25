export interface CompassDrawing {
  /** Filled paths in units of a glyph. The middle one stands between two letters. */
  line: string
  middle: string
  /** Drawn together with a letter. */
  point: string
  /** Bottom of the letter. */
  baseline: number
}

// Longer than the glyph, so that the shadow has no gaps between neighbors.
const TOP_RULE = 'M-2 2h28v2h-28z'
const BOTTOM_RULE = 'M-2 31h28v2h-28z'

export const COMPASS_LETTER_HEIGHT = 15

export const COMPASSES = {
  ticks: {
    label: 'Ticks',
    line: 'M11 2h2v13h-2z',
    middle: 'M11 2h2v26h-2z',
    point: 'M11 2h2v6h-2z',
    baseline: 29,
  },
  pointers: {
    label: 'Pointers',
    line: 'M11 2h2v7h-2z',
    middle: 'M11 2h2v14h-2z',
    point: 'M8 2h8l-4 4z',
    baseline: 26,
  },
  centered: {
    label: 'Centered ticks',
    line: 'M11 14h2v8h-2z',
    middle: 'M11 9h2v18h-2z',
    point: '',
    baseline: 25.5,
  },
  dots: {
    label: 'Dots',
    line: 'M10.3 18a1.7 1.7 0 1 0 3.4 0a1.7 1.7 0 1 0 -3.4 0z',
    middle: 'M9 18a3 3 0 1 0 6 0a3 3 0 1 0 -6 0z',
    point: '',
    baseline: 25.5,
  },
  ruler: {
    label: 'Ruler above',
    line: `${TOP_RULE}M11 3h2v7h-2z`,
    middle: `${TOP_RULE}M11 3h2v14h-2z`,
    point: TOP_RULE,
    baseline: 25,
  },
  scale: {
    label: 'Ruler below',
    line: `${BOTTOM_RULE}M11 25h2v7h-2z`,
    middle: `${BOTTOM_RULE}M11 18h2v14h-2z`,
    point: BOTTOM_RULE,
    baseline: 25,
  },
} satisfies Record<string, CompassDrawing & { label: string }>

export type CompassId = keyof typeof COMPASSES
export type CompassStyle = CompassId | CompassDrawing

export const DEFAULT_COMPASS: CompassId = 'ticks'

export const compassDrawing = (style: CompassStyle): CompassDrawing =>
  typeof style === 'string' ? COMPASSES[style] : style
