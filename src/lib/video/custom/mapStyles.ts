import { drawMap } from './drawnMap'
import { TILE, type Picture, type Tile } from './mapTiles'

/** Where the pictures of a map come from. They need no key. */
export interface MapStyle {
  label: string
  load: (tile: Tile) => Promise<Picture>
  /** Larger pictures have no more details. */
  maxZoom: number
  /** For the description of a video with the map. */
  credit: string
}

async function loadImage(url: string): Promise<Picture> {
  const response = await fetch(url)

  if (response.status === 404) {
    return null
  }

  if (!response.ok) {
    throw new Error(response.statusText)
  }

  const image = await createImageBitmap(await response.blob())
  const canvas = new OffscreenCanvas(TILE, TILE)

  canvas.getContext('2d')!.drawImage(image, 0, 0, TILE, TILE)
  image.close()

  return canvas
}

const DRAWN = {
  maxZoom: 19,
  credit:
    'Map: OpenFreeMap © OpenMapTiles, data from OpenStreetMap, https://www.openstreetmap.org/copyright',
}

const LIGHT = {
  ground: '#f1efe8',
  town: '#e7e4dc',
  farmland: '#f0ecd9',
  grass: '#d9e8c4',
  wood: '#bcd8ab',
  sand: '#f1e4b8',
  water: '#a5cde6',
  building: '#d3cbc0',
  rail: '#a7a3a0',
  path: '#b99b6b',
  road: '#ffffff',
  mainRoad: '#fbd98a',
  roadEdge: '#bdb6a9',
  runway: '#c6c8d3',
}

const DARK = {
  ground: '#282c30',
  town: '#2f3338',
  farmland: '#2c2f2c',
  grass: '#2d382f',
  wood: '#25392c',
  sand: '#3b382e',
  water: '#1d4460',
  building: '#444a51',
  rail: '#737981',
  path: '#6b665a',
  road: '#6a7078',
  mainRoad: '#8f959d',
  roadEdge: '#202326',
  runway: '#5e6570',
}

export const MAP_STYLES: MapStyle[] = [
  { ...DRAWN, label: 'Map', load: (tile) => drawMap(LIGHT, tile) },
  { ...DRAWN, label: 'Dark map', load: (tile) => drawMap(DARK, tile) },
  {
    label: 'Terrain',
    load: ({ zoom, column, row }) =>
      loadImage(`https://a.tile.opentopomap.org/${zoom}/${column}/${row}.png`),
    maxZoom: 17,
    credit:
      'Map data: © OpenStreetMap contributors, SRTM. Map style: © OpenTopoMap (CC-BY-SA), https://opentopomap.org',
  },
  {
    label: 'Satellite',
    load: ({ zoom, column, row }) =>
      loadImage(
        `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${zoom}/${row}/${column}?blankTile=false`,
      ),
    // Closer pictures are only of cities and some countries.
    maxZoom: 17,
    credit: 'Map: © Esri, Vantor, Earthstar Geographics, and the GIS User Community',
  },
]
