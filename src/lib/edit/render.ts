import type { TileSize } from '../font/types'
import type { Steps } from '../steps'

/** Everything is drawn in units of a 24x36 glyph and scaled to the real glyph size. */
export const UNIT_WIDTH = 24
export const UNIT_HEIGHT = 36

const PADDING = 6
const SHEET_COLUMNS = 16
const GLYPHS_PER_STEP = 32
const OUTLINE_STEPS = 24

/** The shadow of the ArduPilot HD fonts: a thin dark edge and a soft copy to the bottom right. */
const SHADOW = { edge: 0.125, offsetX: 0.8, offsetY: 0.95, sigma: 0.5 }

export interface Effect {
  kind: 'shadow' | 'outline'
  /** Outline width in units, or the scale of the shadow. Zero turns the effect off. */
  size: number
  color: string
}

export const DEFAULT_EFFECT: Effect = { kind: 'shadow', size: 1, color: '#000000' }

function createContext(width: number, height: number) {
  const canvas = document.createElement('canvas')

  canvas.width = width
  canvas.height = height
  const context = canvas.getContext('2d', { willReadFrequently: true })

  if (!context) {
    throw new Error('Canvas is not available.')
  }

  return context
}

/** Returns a copy of the drawing filled with one color. */
export function tint(source: CanvasImageSource, width: number, height: number, color: string) {
  const context = createContext(width, height)

  context.drawImage(source, 0, 0, width, height)
  context.globalCompositeOperation = 'source-in'
  context.fillStyle = color
  context.fillRect(0, 0, width, height)

  return context.canvas
}

function addEffect(source: HTMLCanvasElement, { kind, size, color }: Effect, scale: number) {
  const { width, height } = source
  const silhouette = tint(source, width, height, color)
  const context = createContext(width, height)
  const unit = size * scale

  if (kind === 'shadow') {
    context.shadowColor = color
    context.shadowBlur = 2 * SHADOW.sigma * unit
    context.shadowOffsetX = SHADOW.offsetX * unit
    context.shadowOffsetY = SHADOW.offsetY * unit
    context.drawImage(silhouette, 0, 0)
    context.shadowColor = 'transparent'
  }

  const radius = kind === 'shadow' ? SHADOW.edge * unit : unit

  for (let i = 0; i < OUTLINE_STEPS; i++) {
    const angle = (i / OUTLINE_STEPS) * 2 * Math.PI

    context.drawImage(silhouette, Math.cos(angle) * radius, Math.sin(angle) * radius)
  }

  context.drawImage(source, 0, 0)

  return context
}

type DrawTile = (context: CanvasRenderingContext2D, position: number) => void

function renderSheet(
  tile: TileSize,
  first: number,
  count: number,
  effect: Effect,
  draw: DrawTile,
  { columns, rows }: { columns: number; rows: number },
): Uint8ClampedArray[] {
  const scale = tile.width / UNIT_WIDTH
  const padding = PADDING * scale
  const areaWidth = tile.width * columns
  const areaHeight = tile.height * rows
  const cellWidth = areaWidth + 2 * padding
  const cellHeight = areaHeight + 2 * padding
  const sheetColumns = Math.min(SHEET_COLUMNS, count)

  let sheet = createContext(cellWidth * sheetColumns, cellHeight * Math.ceil(count / sheetColumns))

  const cellAt = (position: number) => [
    (position % sheetColumns) * cellWidth,
    Math.floor(position / sheetColumns) * cellHeight,
  ]

  for (let position = 0; position < count; position++) {
    const [left, top] = cellAt(position)

    sheet.save()
    sheet.beginPath()
    sheet.rect(left, top, cellWidth, cellHeight)
    sheet.clip()
    sheet.translate(left + padding, top + padding)
    sheet.scale(scale, scale)
    draw(sheet, first + position)
    sheet.restore()
  }

  if (effect.size > 0) {
    sheet = addEffect(sheet.canvas, effect, scale)
  }

  return Array.from({ length: count }, (_, position) => {
    const [left, top] = cellAt(position)

    return Array.from({ length: columns * rows }, (_, part) => {
      const x = left + padding + (part % columns) * tile.width
      const y = top + padding + Math.floor(part / columns) * tile.height

      return sheet.getImageData(x, y, tile.width, tile.height).data
    })
  }).flat()
}

/**
 * Draws many tiles in steps. Each one is clipped to its own padded cell, so shapes that cross the
 * edge of a glyph still get a correct effect.
 */
export function* renderTiles(
  tile: TileSize,
  count: number,
  effect: Effect,
  draw: DrawTile,
  { columns = 1, rows = 1 } = {},
): Steps<Uint8ClampedArray[]> {
  const perStep = Math.max(1, Math.floor(GLYPHS_PER_STEP / (columns * rows)))
  const tiles: Uint8ClampedArray[] = []

  for (let first = 0; first < count; first += perStep) {
    const size = Math.min(perStep, count - first)

    tiles.push(...renderSheet(tile, first, size, effect, draw, { columns, rows }))
    yield
  }

  return tiles
}
