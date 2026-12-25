export interface HorizonDrawing {
  /** Bars along the horizon, measured from the center of a glyph that is 24 units wide. */
  bars?: [from: number, to: number][]
  thickness?: number
  dots?: number[]
  radius?: number
}

export const HORIZONS = {
  dots: { label: 'Dots', dots: [0], radius: 2 },
  fine: { label: 'Fine dots', dots: [-6, 6], radius: 1.5 },
  short: {
    label: 'Short dashes',
    bars: [
      [-9, -3],
      [3, 9],
    ],
    thickness: 2,
  },
  dashes: { label: 'Dashes', bars: [[-9, 9]], thickness: 2 },
  thick: { label: 'Thick dashes', bars: [[-9, 9]], thickness: 4 },
  // Longer than the glyph, so that the shadow has no gaps between neighbors.
  line: { label: 'Line', bars: [[-14, 14]], thickness: 2 },
} satisfies Record<string, HorizonDrawing & { label: string }>

export type HorizonId = keyof typeof HORIZONS

export type HorizonStyle = HorizonId | HorizonDrawing

export const DEFAULT_HORIZON: HorizonId = 'dots'

export const horizonDrawing = (style: HorizonStyle): Required<HorizonDrawing> => ({
  bars: [],
  thickness: 0,
  dots: [],
  radius: 0,
  ...(typeof style === 'string' ? HORIZONS[style] : style),
})
