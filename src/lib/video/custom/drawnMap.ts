import { EQUATOR, TILE, type Tile } from './mapTiles'
import { EXTENT, readVectorTile, trace, type Feature } from './vectorTile'

/** Says where the newest map is. */
const SOURCE = 'https://tiles.openfreemap.org/planet'

/** The server has no closer tiles, so they are made from these. */
const LAST_ZOOM = 14

export interface MapColors {
  ground: string
  town: string
  farmland: string
  grass: string
  wood: string
  sand: string
  water: string
  building: string
  rail: string
  /** Of small ways through fields and woods. */
  path: string
  road: string
  mainRoad: string
  roadEdge: string
  runway: string
}

type ColorName = keyof MapColors

/** What is drawn first is under the others. */
const AREAS = ['town', 'farmland', 'grass', 'wood', 'sand', 'water', 'runway', 'building'] as const

type AreaName = (typeof AREAS)[number]

const AREA_CLASSES: Record<string, Record<string, AreaName>> = {
  landcover: { farmland: 'farmland', grass: 'grass', wetland: 'grass', wood: 'wood', sand: 'sand' },
  aeroway: { runway: 'runway', taxiway: 'runway', apron: 'runway', helipad: 'runway' },
  landuse: {
    residential: 'town',
    commercial: 'town',
    industrial: 'town',
    retail: 'town',
    cemetery: 'grass',
    pitch: 'grass',
    playground: 'grass',
    stadium: 'grass',
  },
}

/** Layers where all areas look the same. */
const AREA_LAYERS: Record<string, AreaName> = {
  water: 'water',
  building: 'building',
}

interface LineLook {
  color: ColorName
  meters: number
  /** A line is never thinner. Pixels of the map. */
  least: number
  /** Further away there would be too many of them. */
  firstZoom?: number
  isDashed?: boolean
  hasEdge?: boolean
}

/** What is drawn first is under the others. */
const LINES = {
  ditch: { color: 'water', meters: 1.5, least: 0.7, firstZoom: 15 },
  stream: { color: 'water', meters: 3, least: 1, firstZoom: 13 },
  river: { color: 'water', meters: 8, least: 1.5 },
  taxiway: { color: 'runway', meters: 10, least: 1 },
  runway: { color: 'runway', meters: 30, least: 2 },
  path: { color: 'path', meters: 1.5, least: 1, firstZoom: 15, isDashed: true },
  track: { color: 'path', meters: 2.5, least: 1.2, firstZoom: 14 },
  rail: { color: 'rail', meters: 2, least: 1.2 },
  service: { color: 'road', meters: 4, least: 1, firstZoom: 15, hasEdge: true },
  minor: { color: 'road', meters: 7, least: 1.5, firstZoom: 13, hasEdge: true },
  tertiary: { color: 'road', meters: 9, least: 2, hasEdge: true },
  secondary: { color: 'mainRoad', meters: 10, least: 2.2, hasEdge: true },
  primary: { color: 'mainRoad', meters: 12, least: 2.6, hasEdge: true },
  trunk: { color: 'mainRoad', meters: 14, least: 3, hasEdge: true },
  motorway: { color: 'mainRoad', meters: 14, least: 3, hasEdge: true },
} satisfies Record<string, LineLook>

type LineName = keyof typeof LINES

const isLineName = (name: string): name is LineName => name in LINES

/** Other names of the lines. */
const LINE_ALIASES: Record<string, LineName> = { canal: 'river', drain: 'ditch', raceway: 'minor' }

const LINE_LAYERS = new Set(['waterway', 'aeroway', 'transportation'])

const EDGE = 1

/** The shapes of a tile. All that looks the same is one path. */
interface Shapes {
  areas: Map<AreaName, Path2D>
  lines: Map<LineName, Path2D>
}

function lineOf({ layer, shape, texts }: Feature) {
  const name = texts.get('class') ?? ''
  const known = LINE_ALIASES[name] ?? name
  const isSeen = shape === 'line' && LINE_LAYERS.has(layer) && texts.get('brunnel') !== 'tunnel'

  return isSeen && isLineName(known) ? known : null
}

function areaOf({ layer, shape, texts }: Feature) {
  if (shape !== 'polygon') {
    return null
  }

  return AREA_LAYERS[layer] ?? AREA_CLASSES[layer]?.[texts.get('class') ?? ''] ?? null
}

function addTo<Name>(paths: Map<Name, Path2D>, name: Name, feature: Feature) {
  const path = paths.get(name) ?? new Path2D()

  trace(feature, path)
  paths.set(name, path)
}

function sortShapes(features: Feature[]) {
  const shapes: Shapes = { areas: new Map(), lines: new Map() }

  for (const feature of features) {
    const area = areaOf(feature)
    const line = lineOf(feature)

    if (area) {
      addTo(shapes.areas, area, feature)
    } else if (line) {
      addTo(shapes.lines, line, feature)
    }
  }

  return shapes
}

async function request(url: string) {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(response.statusText)
  }

  return response
}

/** Keeps what a function has loaded. After an error it can be asked again. */
function keep<T>(load: (key: string) => Promise<T>) {
  const known = new Map<string, Promise<T>>()

  return (key: string) => {
    const loaded = known.get(key) ?? load(key)

    known.set(key, loaded)
    loaded.catch(() => known.delete(key))

    return loaded
  }
}

const addressOf = keep(async (source) => {
  const { tiles }: { tiles: string[] } = await (await request(source)).json()

  return tiles[0]
})

/** Both colors of the map use the same shapes. */
const shapesOf = keep(async (place) => {
  const [zoom, column, row] = place.split('/')
  const address = await addressOf(SOURCE)
  const url = address.replace('{z}', zoom).replace('{x}', column).replace('{y}', row)

  return sortShapes(readVectorTile(new Uint8Array(await (await request(url)).arrayBuffer())))
})

function metersPerPixel({ zoom, row }: Tile) {
  const size = 2 ** zoom
  const latitude = Math.atan(Math.sinh(Math.PI * (1 - (2 * (row + 0.5)) / size)))

  return (EQUATOR * Math.cos(latitude)) / size / TILE
}

/** Draws a tile of the map from the shapes of OpenFreeMap, which has no names. */
export async function drawMap(colors: MapColors, tile: Tile) {
  const { zoom, column, row } = tile
  const closer = 2 ** Math.max(0, zoom - LAST_ZOOM)

  const { areas, lines } = await shapesOf(
    [Math.min(zoom, LAST_ZOOM), Math.floor(column / closer), Math.floor(row / closer)].join('/'),
  )

  const canvas = new OffscreenCanvas(TILE, TILE)
  const context = canvas.getContext('2d')!
  const scale = (TILE * closer) / EXTENT
  const meters = metersPerPixel(tile)

  context.fillStyle = colors.ground
  context.fillRect(0, 0, TILE, TILE)
  context.translate(-(column % closer) * TILE, -(row % closer) * TILE)
  context.scale(scale, scale)
  context.lineJoin = 'round'

  for (const name of AREAS) {
    const area = areas.get(name)

    if (area) {
      context.fillStyle = colors[name]
      context.fill(area)
    }
  }

  const seen = Object.entries<LineLook>(LINES).flatMap(([name, look]) => {
    const line = lines.get(name as LineName)

    return line && zoom >= (look.firstZoom ?? 0) ? [{ line, look }] : []
  })

  const strokeLine = (line: Path2D, look: LineLook, color: ColorName, edge: number) => {
    const width = Math.max(look.least, look.meters / meters) + 2 * edge

    context.strokeStyle = colors[color]
    context.lineWidth = width / scale
    context.lineCap = look.isDashed ? 'butt' : 'round'
    context.setLineDash(look.isDashed ? [4 / scale, 3 / scale] : [])
    context.stroke(line)
  }

  // All edges come first, so that crossings stay open.
  for (const { line, look } of seen) {
    if (look.hasEdge) {
      strokeLine(line, look, 'roadEdge', EDGE)
    }
  }

  for (const { line, look } of seen) {
    strokeLine(line, look, look.color, 0)
  }

  return canvas
}
