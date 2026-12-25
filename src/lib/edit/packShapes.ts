import type { IconLayer, IconPack } from './iconPacks'
import { UNIT_HEIGHT, UNIT_WIDTH } from './render'

/** Shapes that have too many variants for the icon sets. They are drawn in units of a glyph. */

type Point = [x: number, y: number]
type Look = IconPack['look']

const PIXEL = 2

const toPath = (points: Point[]) => `M${points.map((point) => point.join(' ')).join('L')}Z`

/** Tells whether the point is inside the polygon or closer to its edge than the margin. */
function isCovered(points: Point[], [x, y]: Point, margin: number) {
  let isInside = false

  for (let i = 0; i < points.length; i++) {
    const [x1, y1] = points[i]
    const [x2, y2] = points[(i + 1) % points.length]
    const [dx, dy] = [x2 - x1, y2 - y1]
    const along = ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)
    const nearest = Math.min(1, Math.max(0, along))

    if (Math.hypot(x1 + dx * nearest - x, y1 + dy * nearest - y) < margin) {
      return true
    }

    if (y1 > y !== y2 > y && x < x1 + (dx * (y - y1)) / dy) {
      isInside = !isInside
    }
  }

  return isInside
}

function pixelPath(points: Point[]) {
  let path = ''

  for (let y = 0; y < UNIT_HEIGHT; y += PIXEL) {
    for (let x = 0; x < UNIT_WIDTH; x += PIXEL) {
      if (isCovered(points, [x + PIXEL / 2, y + PIXEL / 2], 0.8)) {
        path += `M${x} ${y}h${PIXEL}v${PIXEL}h-${PIXEL}Z`
      }
    }
  }

  return path
}

function pathLayers(look: Exclude<Look, 'pixel'>, path: string): IconLayer[] {
  switch (look) {
    case 'outline':
      return [{ path, stroke: 2 }]
    case 'bold':
      return [{ path, stroke: 3 }]
    case 'solid':
      return [{ path }, { path, stroke: 2 }]
    case 'duotone':
      return [
        { path, soft: true },
        { path, stroke: 1.7 },
      ]
  }
}

const polygonLayers = (look: Look, points: Point[]): IconLayer[] =>
  look === 'pixel' ? [{ path: pixelPath(points) }] : pathLayers(look, toPath(points))

const ARROW: Point[] = [
  [0, -10],
  [8, -0.5],
  [3.2, -0.5],
  [3.2, 10],
  [-3.2, 10],
  [-3.2, -0.5],
  [-8, -0.5],
]

const TILT = 0.55
const PERSPECTIVE = 0.022

/** A tilted arrow lies on the ground and is seen from behind and above. */
export function arrowLayers(look: Look, degrees: number, isTilted: boolean): IconLayer[] {
  const angle = (degrees * Math.PI) / 180
  const [sin, cos] = [Math.sin(angle), Math.cos(angle)]

  const points = ARROW.map(([x, y]): Point => {
    const [across, along] = [x * cos - y * sin, x * sin + y * cos]
    const scale = isTilted ? 1 / (1 - along * PERSPECTIVE) : 1

    const turned = [
      across * scale + UNIT_WIDTH / 2,
      along * scale * (isTilted ? TILT : 1) + UNIT_HEIGHT / 2,
    ]

    return turned.map((value) => Number(value.toFixed(2))) as Point
  })

  return polygonLayers(look, points)
}

/** The height is negative for a triangle that points down. */
export const triangleLayers = (look: Look, tip: number, height: number): IconLayer[] =>
  polygonLayers(look, [
    [12, tip],
    [19, tip + height],
    [5, tip + height],
  ])

const WING = 'M2.5 10.5C2.5 7 7 5.5 14 7.5V12C10 13.5 2.5 14 2.5 10.5Z'
const PIXEL_WING = 'M4 6h6v2h-6ZM2 8h12v4h-12ZM4 12h8v2h-8Z'
const FLAP = 'M17.5 10L22 19.5L16.8 13.5Z'
const PIXEL_FLAP = 'M16 10h2v2h-2ZM16 12h4v2h-4ZM18 14h2v2h-2ZM18 16h4v2h-4ZM20 18h2v2h-2Z'

/** A wing from the side with its flap down. */
export function flapLayers(look: Look): IconLayer[] {
  if (look === 'pixel') {
    return [{ path: PIXEL_WING }, { path: PIXEL_FLAP }]
  }

  return [
    ...pathLayers(look, WING),
    { path: FLAP },
    { path: FLAP, stroke: look === 'bold' ? 1.8 : 1.2 },
  ]
}

const CASE = 'M8 8H16a2 2 0 0 1 2 2V29a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z'
const CAP = 'M9 4H15V7H9Z'
const WELL = 'M8 9.5H16V29.5H8Z'
const PIXEL_CASE = 'M10 6h4v2h-4ZM6 8h12v2h-12ZM6 30h12v2h-12ZM6 10h2v20h-2ZM16 10h2v20h-2Z'

export const BATTERY_LEVELS = 6
const LEVEL_HEIGHT = 3

/** The charge has a color of its own. */
export function batteryLayers(look: Look, level: number, color?: string): IconLayer[] {
  const bars = (x: number, bottom: number) =>
    Array.from({ length: level }, (_, i) => {
      const y = bottom - 2 - i * LEVEL_HEIGHT

      return `M${x} ${y}H${UNIT_WIDTH - x}v2H${x}Z`
    }).join('')

  const top = 28.5 - level * LEVEL_HEIGHT
  const column = level > 0 ? `M9 ${top}H15V28.5H9Z` : ''

  switch (look) {
    case 'outline':
      return [{ path: CASE, stroke: 2 }, { path: CAP }, { path: bars(8, 29), color }]
    case 'bold':
      return [{ path: CASE, stroke: 3 }, { path: CAP }, { path: column, color }]
    case 'solid':
      return [
        { path: CASE },
        { path: CASE, stroke: 2 },
        { path: CAP },
        { path: WELL, soft: true },
        { path: column, color },
      ]
    case 'duotone':
      return [
        { path: CASE, soft: true },
        { path: CASE, stroke: 1.7 },
        { path: CAP },
        { path: column, color },
      ]
    case 'pixel':
      return [{ path: PIXEL_CASE }, { path: bars(10, 28), color }]
  }
}
