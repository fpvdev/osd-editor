import type { Place } from '../../log/location'
import { clamp } from '../../numbers'
import type { OsdContext } from '../../osd/paint'

import type { MapStyle } from './mapStyles'
import { EQUATOR, loadTiles, pictureOf, TILE, tilesVersion, type Tile } from './mapTiles'

const RADIANS_PER_UNIT = Math.PI / 180 / 1e7
const FULL_TURN = 360e7

/** Shown where a map has no picture or is not loaded yet. */
const NO_PICTURE = 'black'

/** Where a place is on the map of the whole world, from 0 to 1. */
export const worldPoint = ({ latitude, longitude }: Place) => ({
  x: longitude / FULL_TURN + 0.5,
  y: 0.5 - Math.asinh(Math.tan(latitude * RADIANS_PER_UNIT)) / (2 * Math.PI),
})

/** The map of the whole world would be so many meters wide with the scale of a place. */
const worldWidth = ({ latitude }: Place) => EQUATOR * Math.cos(latitude * RADIANS_PER_UNIT)

interface PictureOptions {
  start: Place
  /** Pixels of the picture from the middle to the furthest point. */
  reach: number
  metersPerPixel: number
  /** From 0 to 1. */
  opacity: number
}

/** Draws the part of a map around a place. */
export function createMapPicture(style: MapStyle, options: PictureOptions) {
  const { start, reach: shownReach, metersPerPixel, opacity } = options
  const usualZoom = Math.round(Math.log2(worldWidth(start) / metersPerPixel / TILE))
  const zoom = clamp(usualZoom, 0, style.maxZoom)
  const size = 2 ** zoom
  const canvas = new OffscreenCanvas(1, 1)
  const joined = canvas.getContext('2d')!
  let shown = ''

  /** Finds the tiles around a place. */
  const tilesAround = (place: Place, reach: number) => {
    const point = worldPoint(place)
    const x = point.x * size
    const y = point.y * size
    /** Pixels of the picture for a tile. */
    const scale = worldWidth(place) / metersPerPixel / size
    const column = Math.floor(x - reach / scale)
    const row = Math.floor(y - reach / scale)
    const columns = Math.floor(x + reach / scale) - column + 1
    const rows = Math.floor(y + reach / scale) - row + 1

    const tiles = Array.from({ length: columns * rows }, (_, i) => ({
      left: i % columns,
      top: Math.floor(i / columns),
    }))
      .map(({ left, top }) => ({
        left,
        top,
        // The map goes on behind its left and right edges.
        tile: { zoom, column: (column + left + size) % size, row: row + top } satisfies Tile,
      }))
      .filter(({ tile }) => tile.row >= 0 && tile.row < size)

    return {
      left: column - x,
      top: row - y,
      scale,
      columns,
      rows,
      tiles,
      key: [column, row, columns, rows].join(),
    }
  }

  type Around = ReturnType<typeof tilesAround>

  /** A turned map would show the edges of its tiles, so they are joined before. */
  const join = ({ tiles, columns, rows, key }: Around) => {
    const pictures = tiles.map(({ tile, ...position }) => ({
      ...position,
      picture: pictureOf(style, tile),
    }))

    const next = `${key},${tilesVersion()}`

    if (next === shown) {
      return
    }

    shown = next
    canvas.width = columns * TILE
    canvas.height = rows * TILE
    joined.fillStyle = NO_PICTURE
    joined.fillRect(0, 0, canvas.width, canvas.height)

    for (const { left, top, picture } of pictures) {
      if (picture) {
        joined.drawImage(picture, left * TILE, top * TILE)
      }
    }
  }

  return {
    /** The place is in the origin of the context, and north is up. */
    drawOn: (context: OsdContext, place: Place) => {
      const around = tilesAround(place, shownReach)
      const { left, top, scale, columns, rows } = around

      join(around)
      context.imageSmoothingEnabled = true
      context.imageSmoothingQuality = 'high'
      context.globalAlpha = opacity
      context.drawImage(canvas, left * scale, top * scale, columns * scale, rows * scale)
      context.globalAlpha = 1
    },
    /** The margin is how far the shown places can be from these places. */
    load: (places: Place[], margin: number, signal: AbortSignal) =>
      loadTiles(
        style,
        places.flatMap((place) =>
          tilesAround(place, shownReach + margin).tiles.map(({ tile }) => tile),
        ),
        signal,
      ),
  }
}
