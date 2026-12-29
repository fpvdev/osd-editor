import { VideoError } from '../boxes'

import type { MapStyle } from './mapStyles'

/** Pixels. */
export const TILE = 256

export interface Tile {
  zoom: number
  column: number
  row: number
}

/** After an error the editor waits before it asks again. */
const RETRY_MS = 10_000
const PARALLEL = 6

/** Null when the map has nothing there. */
type Picture = OffscreenCanvas | null

const pictures = new Map<string, Picture>()
const loading = new Map<string, Promise<void>>()
const failedAt = new Map<string, number>()
let version = 0

/** Changes with every new picture. */
export const tilesVersion = () => version

const keyOf = ({ label }: MapStyle, { zoom, column, row }: Tile) =>
  [label, zoom, column, row].join('/')

/** Makes a light map dark and gray, so that the path stands out. */
function darken(context: OffscreenCanvasRenderingContext2D) {
  const steps = [
    ['difference', 'white'],
    ['saturation', 'gray'],
    // Makes the differences between dark colors larger.
    ['color-dodge', '#999'],
  ] as const

  for (const [operation, color] of steps) {
    context.globalCompositeOperation = operation
    context.fillStyle = color
    context.fillRect(0, 0, TILE, TILE)
  }
}

async function fetchPicture({ urlOf, isDark }: MapStyle, { zoom, column, row }: Tile) {
  const response = await fetch(urlOf(zoom, column, row))

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw new Error(response.statusText)
  }

  const image = await createImageBitmap(await response.blob())
  const canvas = new OffscreenCanvas(TILE, TILE)
  const context = canvas.getContext('2d')!

  context.drawImage(image, 0, 0, TILE, TILE)
  image.close()

  if (isDark) {
    darken(context)
  }

  return canvas
}

function loadTile(style: MapStyle, tile: Tile) {
  const key = keyOf(style, tile)

  if (pictures.has(key)) {
    return Promise.resolve()
  }

  const load = async () => {
    try {
      pictures.set(key, await fetchPicture(style, tile))
      version++
    } catch (cause) {
      failedAt.set(key, performance.now())
      throw cause
    } finally {
      loading.delete(key)
    }
  }

  const promise = loading.get(key) ?? load()

  loading.set(key, promise)

  return promise
}

/** The picture of a tile, or null until it is loaded. */
export function pictureOf(style: MapStyle, tile: Tile): Picture {
  const key = keyOf(style, tile)
  const hasJustFailed = performance.now() - (failedAt.get(key) ?? -Infinity) < RETRY_MS

  if (!pictures.has(key) && !loading.has(key) && !hasJustFailed) {
    loadTile(style, tile).catch(() => {})
  }

  return pictures.get(key) ?? null
}

/** Loads all tiles that a saved video shows. */
export async function loadTiles(style: MapStyle, tiles: Tile[], signal: AbortSignal) {
  const waiting = [...new Map(tiles.map((tile) => [keyOf(style, tile), tile])).values()]

  const loadNext = async () => {
    for (let tile = waiting.pop(); tile; tile = waiting.pop()) {
      signal.throwIfAborted()
      await loadTile(style, tile)
    }
  }

  try {
    await Promise.all(Array.from({ length: PARALLEL }, loadNext))
  } catch {
    signal.throwIfAborted()

    throw new VideoError('The map could not be loaded. Check the connection, or turn the map off.')
  }
}
