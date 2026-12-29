import { VideoError } from '../boxes'

import type { MapStyle } from './mapStyles'

/** Pixels. */
export const TILE = 256

/** Of the earth in the projection of the maps, in meters. */
export const EQUATOR = 40_075_016.686

export interface Tile {
  zoom: number
  column: number
  row: number
}

/** After an error the editor waits before it asks again. */
const RETRY_MS = 10_000
/** The servers do not want more. */
const PARALLEL = 4

/** Null when the map has nothing there. */
export type Picture = OffscreenCanvas | null

const pictures = new Map<string, Picture>()
const loading = new Map<string, Promise<void>>()
const failedAt = new Map<string, number>()
let version = 0

/** Changes with every new picture. */
export const tilesVersion = () => version

const keyOf = ({ label }: MapStyle, { zoom, column, row }: Tile) =>
  [label, zoom, column, row].join('/')

function loadTile(style: MapStyle, tile: Tile) {
  const key = keyOf(style, tile)

  if (pictures.has(key)) {
    return Promise.resolve()
  }

  const load = async () => {
    try {
      pictures.set(key, await style.load(tile))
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
