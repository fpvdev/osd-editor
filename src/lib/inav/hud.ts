/*
 * The parts of the OSD that INAV draws around other elements: the horizon, the crosshair with
 * its markers, and the maps. Ported from osd.c, osd_grid.c and osd_hud.c of INAV 9.1.
 */
import { clamp } from '../numbers'
import type { Grid } from '../osd/display'
import { type Part } from '../osd/firmware'

import { cardinal, formatNumber, symbol, toDistance, toHeadingAngle, toSignedAngle } from './format'
import type { Readings } from './readings'
import type { Settings, SidebarScroll } from './settings'

const { abs, floor, fround, max, min, round, sin, cos, trunc } = Math

const toRadians = (degrees: number) => (degrees * Math.PI) / 180
const toDegrees = (radians: number) => (radians * 180) / Math.PI

export interface Screen extends Grid {
  isBlank: (x: number, y: number) => boolean
}

interface Sidebar {
  value: number
  direction: number
  idle: number
}

/** What INAV carries from one frame to the next. */
export interface Memory {
  time: number
  mapScales: Record<string, number>
  mapScale: number
  mapReference: string
  left: Sidebar
  right: Sidebar
}

const newSidebar = (): Sidebar => ({ value: 0, direction: 0, idle: 0 })

export const createMemory = (): Memory => ({
  time: 0,
  mapScales: {},
  mapScale: 0,
  mapReference: '',
  left: newSidebar(),
  right: newSidebar(),
})

export const crosshairPosition = ({ columns, rows }: Grid, { horizonOffset }: Settings) => ({
  x: trunc(columns / 2),
  y: trunc(rows / 2) - horizonOffset,
})

const HORIZON_HALF_WIDTH = 5
const HORIZON_HALF_HEIGHT = 4
const HORIZONTAL_SYMBOLS = 9
const VERTICAL_SYMBOLS = 6
const CELL_RATIO = 12 / 18.46
/** INAV takes every screen of this size for PAL. */
const PAL = { columns: 30, rows: 16, cellRatio: 12 / 15 }

const isPal = ({ columns, rows }: Grid) => columns === PAL.columns && rows === PAL.rows

export function drawHorizon(
  readings: Readings,
  settings: Settings,
  { isBlank, ...grid }: Screen,
): Part[] {
  const { isRollReversed, isTiltCompensated, cameraTilt } = settings
  const roll = isRollReversed ? -readings.roll : readings.roll
  const pitch = readings.pitch - (isTiltCompensated ? cameraTilt * 10 : 0)
  const cellRatio = isPal(grid) ? PAL.cellRatio : CELL_RATIO
  const center = crosshairPosition(grid, settings)
  const angle = toRadians(roll / 10)
  const isInverted = abs(roll) > 900
  const scale = (HORIZON_HALF_HEIGHT + 0.5) / toRadians(settings.maxHorizonPitch)
  const offset = toRadians((isInverted ? -pitch : pitch) / 10) * scale
  const [ky, kx] = [sin(angle), cos(angle)]
  const parts: Part[] = []

  const put = (dx: number, dy: number, text: string) => {
    const [x, y] = [center.x + dx, center.y - dy]

    if (isBlank(x, y)) {
      parts.push({ x, y, text })
    }
  }

  if (abs(ky) < abs(kx)) {
    for (let dx = -HORIZON_HALF_WIDTH; dx <= HORIZON_HALF_WIDTH; dx++) {
      const position = cellRatio * dx * (ky / kx) + offset + 0.49
      const dy = floor(position)
      const step = HORIZONTAL_SYMBOLS - 1 - trunc((position - dy) * HORIZONTAL_SYMBOLS)

      if (abs(dy) <= HORIZON_HALF_HEIGHT) {
        put(dx, dy, symbol('AH_H_START', step))
      }
    }

    return parts
  }

  for (let dy = -HORIZON_HALF_HEIGHT; dy <= HORIZON_HALF_HEIGHT; dy++) {
    const position = (dy / cellRatio - offset) * (kx / ky) + 0.5
    const dx = floor(position)

    if (abs(dx) <= HORIZON_HALF_WIDTH) {
      put(dx, dy, symbol('AH_V_START', trunc((position - dx) * VERTICAL_SYMBOLS)))
    }
  }

  return parts
}

const SCROLLS: Record<SidebarScroll, { step: number; valueOf: (r: Readings) => number }> = {
  none: { step: 1, valueOf: () => 0 },
  altitude: { step: 20, valueOf: ({ altitude }) => altitude },
  speed: { step: 20, valueOf: ({ groundSpeed }) => groundSpeed },
  'home-distance': { step: 5, valueOf: ({ homeDistance }) => homeDistance },
}

const DECORATIONS = 6
const DECORATION = 3
const SIDEBAR_DELAY = 100
const IDLE_UPDATES = 3

function scroll(kind: SidebarScroll, readings: Readings) {
  const { step, valueOf } = SCROLLS[kind]
  const steps = trunc(trunc(valueOf(readings)) / step) % DECORATIONS

  return symbol('AH_DECORATION_MIN', (DECORATION - steps + DECORATIONS) % DECORATIONS)
}

function updateSidebar(sidebar: Sidebar, value: number): Sidebar {
  if (value !== sidebar.value) {
    return { value, direction: Math.sign(value - sidebar.value), idle: 0 }
  }

  return sidebar.idle > IDLE_UPDATES
    ? { ...sidebar, direction: 0 }
    : { ...sidebar, idle: sidebar.idle + 1 }
}

const SIDEBAR_X = 7

export function drawSidebars(
  readings: Readings,
  settings: Settings,
  grid: Grid,
  memory: Memory,
): Part[] {
  const { leftSidebar, rightSidebar, sidebarHeight, sidebarOffset, hasSidebarArrows } = settings
  const { x, y } = crosshairPosition(grid, settings)
  const left = max(x - SIDEBAR_X - sidebarOffset, 0)
  const right = min(x + SIDEBAR_X + sidebarOffset, grid.columns - 1)

  if (readings.time - memory.time > SIDEBAR_DELAY) {
    memory.time = readings.time
    memory.left = updateSidebar(memory.left, trunc(SCROLLS[leftSidebar].valueOf(readings)))
    memory.right = updateSidebar(memory.right, trunc(SCROLLS[rightSidebar].valueOf(readings)))
  }

  const side = (
    column: number,
    arrowColumn: number,
    kind: SidebarScroll,
    { direction }: Sidebar,
  ): Part[] => {
    const text = scroll(kind, readings)
    const rows = sidebarHeight > 0 ? sidebarHeight * 2 + 1 : 0
    const ladder = Array.from({ length: rows }, (_, i) => ({
      x: column,
      y: y - sidebarHeight + i,
      text,
    }))

    if (!hasSidebarArrows) {
      return ladder
    }

    const isMoving = kind !== 'none'
    const up = isMoving && direction > 0 ? symbol('AH_DECORATION_UP') : ' '
    const down = isMoving && direction < 0 ? symbol('AH_DECORATION_DOWN') : ' '

    return [
      { x: arrowColumn, y: y - sidebarHeight - 1, text: up },
      { x: arrowColumn, y: y + sidebarHeight + 1, text: down },
      ...ladder,
    ]
  }

  return [
    ...side(left, x - SIDEBAR_X, leftSidebar, memory.left),
    ...side(right, x + SIDEBAR_X, rightSidebar, memory.right),
    { x: left + 1, y, text: symbol('AH_RIGHT') },
    { x: right - 1, y, text: symbol('AH_LEFT') },
  ]
}

const AIRCRAFT = 2

function drawCrosshair(style: number, x: number, y: number): Part {
  if (style === 1) {
    return {
      x: x - 1,
      y,
      text: ['LEFT', 'CENTER', 'RIGHT'].map((n) => symbol(`AH_CH_${n}`)).join(''),
    }
  }

  if (style === AIRCRAFT) {
    const text = [0, 1, 2, 3, 4].map((part) => symbol(`AH_CH_AIRCRAFT${part}`)).join('')

    return { x: x - 2, y, text }
  }

  const text = [0, 1, 2].map((part) => symbol(`AH_CH_TYPE${style}`, part)).join('')

  return { x: x - 1, y, text }
}

/** Arrows grow from one to three as the home gets further from the center. */
function levelOf(degrees: number, limits: number[]) {
  return limits.filter((limit) => degrees >= limit).length
}

const HORIZONTAL_LIMITS = [6, 16, 38]
const VERTICAL_LIMITS = [5, 10, 15]

function drawHoming(r: Readings, { cameraTilt }: Settings, x: number, y: number): Part[] {
  const error = toSignedAngle(trunc(r.homeDirection - r.yaw / 10))
  const isBehind = abs(error) >= 90
  const near = error < 0 ? 'L' : 'R'
  const far = error < 0 ? 'R' : 'L'
  const offsets = { L: -2, R: 2 }
  const nearLevel = isBehind ? 3 : levelOf(abs(error), HORIZONTAL_LIMITS)
  const farLevel = isBehind ? levelOf(abs(error), [90, 126, 162]) : 0
  const parts: Part[] = []

  // INAV clears the cells without an arrow.
  const put = (side: 'L' | 'R', level: number) => {
    const text = level > 0 ? symbol(`HUD_ARROWS_${side}${level}`) : ' '

    parts.push({ x: x + offsets[side], y, text })
  }

  put(near, nearLevel)
  put(far, farLevel)

  parts.push({ x, y: y - 1, text: ' ' }, { x, y: y + 1, text: ' ' })

  if (isBehind) {
    return parts
  }

  const homeAngle = toDegrees(Math.atan2(trunc(r.altitude / 100), r.homeDistance))
  const vertical = trunc(homeAngle - trunc(r.pitch / 10) + cameraTilt)
  const level = levelOf(abs(vertical), VERTICAL_LIMITS)

  if (level > 0) {
    const direction = vertical < 0 ? 'U' : 'D'

    parts.push({ x, y: y + Math.sign(vertical), text: symbol(`HUD_ARROWS_${direction}${level}`) })
  }

  return parts
}

interface Point {
  distance: number
  direction: number
  altitude: number
  text: string
  kind: 'home' | 'peer' | 'waypoint'
  heading?: number
  signal?: number
  number?: number
  index?: number
}

const HUD_HALF_WIDTH = 15
const SECONDS_PER_VALUE = 3

/** osdHudDrawPoi: a marker over the place on the camera image where something is. */
function drawPoint(
  point: Point,
  r: Readings,
  settings: Settings,
  { columns, rows, isBlank }: Screen,
): Part[] {
  const { cameraWidth, cameraHeight, cameraTilt, hudMarginX, hudMarginY } = settings
  const center = crosshairPosition({ columns, rows }, settings)
  const error = toSignedAngle(trunc(point.direction + r.panOffset - r.yaw / 10))
  const [minX, maxX] = [hudMarginX + 2, columns - hudMarginX - 3]
  const [minY, maxY] = [hudMarginY, rows - hudMarginY - 2]
  const half = trunc(cameraWidth / 2)

  const scaledX = sin(toRadians(error)) / sin(toRadians(half))
  let x = trunc(center.x + HUD_HALF_WIDTH * scaledX)
  let y = center.y - 1
  const isVisible = abs(error) < half && x >= minX && x <= maxX

  if (isVisible) {
    const slope = toDegrees(Math.atan2(-point.altitude, point.distance))
    const errorY = trunc(slope - trunc(r.pitch / 10) + cameraTilt)
    const scaledY = sin(toRadians(errorY)) / sin(toRadians(trunc(cameraHeight / 2)))

    y = trunc(clamp(center.y + trunc(rows / 2) * scaledY, minY, maxY - 1))
  } else {
    x = error > 0 ? maxX : minX
  }

  const parts: Part[] = []
  const put = (dx: number, dy: number, text: string) => parts.push({ x: x + dx, y: y + dy, text })

  if (!isVisible || point.kind === 'peer') {
    if (!isBlank(x, y)) {
      y = center.y - 3

      while (!isBlank(x, y) && y < maxY - 3) {
        y += 2
      }
    }

    if (point.kind === 'peer') {
      put(2, 0, cardinal(error, settings))
    } else {
      const side = error > 0 ? 'R' : 'L'
      const level = 3 - clamp(trunc((180 - abs(error)) / 45), 0, 2)

      put(error > 0 ? 2 : -2, 0, symbol(`HUD_ARROWS_${side}${level}`))
    }
  }

  put(0, 0, point.text)

  if (point.kind === 'peer') {
    const heading = toHeadingAngle(trunc((point.heading ?? 0) - r.yaw / 10))

    put(-1, 0, symbol('DECORATION', trunc((heading + 22) / 45) % 8))
    put(1, 0, symbol(`HUD_SIGNAL_${point.signal ?? 0}`))
  }

  if (point.kind === 'waypoint') {
    put(-1, 0, symbol('HUD_ARROWS_U1', point.index))
    put(1, 0, String((point.number ?? 0) % 10))
  }

  put(-1, 1, pointValue(point, r, settings))

  return parts
}

function pointValue({ kind, altitude, distance }: Point, r: Readings, settings: Settings) {
  const { units } = settings
  const length = kind === 'peer' ? 4 : 3
  const isAltitude =
    kind !== 'home' && trunc(r.time / 1000) % (SECONDS_PER_VALUE * 2) < SECONDS_PER_VALUE

  if (!isAltitude) {
    const { value, scale } = toDistance(distance * 100, units)

    return formatNumber(value, { length, scale, scaledDecimals: length }, settings).text
  }

  const isMetric = units === 'metric' || units === 'metric-mph'
  const height = isMetric ? altitude : trunc((altitude * 100) / 30.48)
  const icon = symbol(`AH_DECORATION_${altitude >= 0 ? 'UP' : 'DOWN'}`)

  return kind === 'peer'
    ? icon + String(abs(clamp(height, -999, 999))).padStart(3)
    : icon +
        String(clamp(height, -99, 99))
          .padStart(3)
          .slice(1)
}

export function drawHud(r: Readings, settings: Settings, screen: Screen): Part[] {
  const { x, y } = crosshairPosition(screen, settings)
  const parts = [drawCrosshair(settings.crosshair, x, y)]

  if (!r.hasFix || !r.hasHeading) {
    return parts
  }

  if (settings.hasHomingArrows && r.hasHome) {
    parts.push(...drawHoming(r, settings, x, y))
  }

  const points: Point[] = []

  if (settings.hasHomePoint) {
    points.push({
      kind: 'home',
      text: symbol('HOME'),
      distance: r.homeDistance,
      direction: r.homeDirection,
      altitude: trunc(-r.altitude / 100),
    })
  }

  r.peers.slice(0, settings.hudPeers).forEach((peer, i) => {
    if (peer.distance >= settings.hudPeerMin && peer.distance <= settings.hudPeerMax) {
      points.push({ kind: 'peer', text: String.fromCharCode(65 + i), ...peer })
    }
  })

  // INAV shows no waypoints at all when fewer than this are left.
  const count = r.waypoints.length < settings.hudWaypoints ? 0 : settings.hudWaypoints

  // The next waypoint comes last to stay on top of the others.
  r.waypoints
    .slice(0, count)
    .map((waypoint, index): Point => {
      return { kind: 'waypoint', text: symbol('WAYPOINT'), index, ...waypoint }
    })
    .reverse()
    .forEach((point) => points.push(point))

  for (const point of points) {
    const written = new Set(
      parts.flatMap(({ x: start = 0, y: row = 0, text }) =>
        [...text].map((_, i) => `${start + i} ${row}`),
      ),
    )

    const isBlank = (column: number, row: number) =>
      screen.isBlank(column, row) && !written.has(`${column} ${row}`)

    parts.push(...drawPoint(point, r, settings, { ...screen, isBlank }))
  }

  return parts
}

const MAP_MARGIN = { x: 5, y: 3 }
const CELL = { width: 12, height: 18 }
const FIRST_SCALES = { imperial: 16, uk: 16, aviation: 18, metric: 10, 'metric-mph': 10 }
const SCALE_FACTOR = 2
const MAX_TRIES = 50

export type MapKind = 'MAP_NORTH' | 'MAP_TAKEOFF' | 'RADAR'

/** osdDrawMap: the craft around the home, or on the radar the home around the craft. */
export function drawMap(
  kind: MapKind,
  r: Readings,
  settings: Settings,
  screen: Screen,
  memory: Memory,
): Part[] {
  const isRadar = kind === 'RADAR'
  const yaw = trunc(r.yaw / 10)
  const northOrTakeoff = kind === 'MAP_NORTH' ? 0 : r.takeoffHeading
  const reference = isRadar ? yaw : northOrTakeoff
  const direction = isRadar ? toHeadingAngle(r.homeDirection + 180) : r.homeDirection

  const [midX, midY] = [trunc(screen.columns / 2), trunc(screen.rows / 2)]
  const [maxX, maxY] = [screen.columns - 1 - MAP_MARGIN.x, screen.rows - 1 - MAP_MARGIN.y]
  const center = symbol(isRadar ? 'ARROW_UP' : 'HOME')
  const parts: Part[] = [{ x: midX, y: midY, text: center }]

  const firstScale = FIRST_SCALES[settings.units]
  const reduction = trunc(min(midX - MAP_MARGIN.x, midY - MAP_MARGIN.y) / 2)
  let scale = memory.mapScales[kind] ?? firstScale

  if (scale > firstScale && r.homeDistance < scale * reduction) {
    scale /= SCALE_FACTOR
  }

  const angle = toRadians(toHeadingAngle(direction - reference))

  for (let i = 0; r.hasFix && i < MAX_TRIES; i++) {
    const points = trunc(r.homeDistance / (scale / CELL.height))
    const x = midX - round((points * sin(angle)) / CELL.width)
    const y = midY + round((points * cos(angle)) / CELL.height)

    if (x < MAP_MARGIN.x || x > maxX || y < MAP_MARGIN.y || y > maxY) {
      scale *= SCALE_FACTOR
      continue
    }

    const isCenter = x === midX && y === midY

    if (isCenter && trunc(r.time / 1000) % 2 === 0) {
      break
    }

    if (!isCenter && !screen.isBlank(x, y)) {
      const isNear =
        abs(x - midX) <= trunc((maxX - MAP_MARGIN.x) / 4) &&
        abs(y - midY) <= trunc((maxY - MAP_MARGIN.y) / 4)

      scale = isNear && scale > SCALE_FACTOR ? trunc(scale / SCALE_FACTOR) : scale * SCALE_FACTOR
      continue
    }

    parts.push({ x, y, text: isRadar ? symbol('HOME') : arrowAt(trunc(r.yaw / 10 - reference)) })
    break
  }

  memory.mapScales[kind] = scale
  memory.mapScale = max(scale, 0)
  memory.mapReference = { MAP_NORTH: 'N', MAP_TAKEOFF: 'T', RADAR: '' }[kind]

  return parts
}

const arrowAt = (degrees: number) => symbol('ARROW_UP', trunc((toHeadingAngle(degrees) * 2) / 45))

export function drawMapScale(settings: Settings, { mapScale }: Memory) {
  const { units } = settings

  if (mapScale === 0) {
    return `${symbol('SCALE')}----`
  }

  if (units === 'metric' || units === 'metric-mph') {
    const format = { length: 3, scale: 1000, scaledDecimals: 2 }
    const { text, isScaled } = formatNumber(mapScale * 100, format, settings)

    return symbol('SCALE') + text + symbol(isScaled ? 'KM' : 'M')
  }

  const isAviation = units === 'aviation'
  const value = mapScale * fround(100 / (isAviation ? 1852.001 : 1609.344))

  return (
    symbol('SCALE') +
    formatNumber(value, { length: 3, decimals: 2 }, settings).text +
    symbol(isAviation ? 'NM' : 'MI')
  )
}

export const drawMapReference = ({ mapReference }: Memory): Part[] => [
  { text: symbol('DECORATION') },
  { y: 1, text: mapReference || '-' },
]
