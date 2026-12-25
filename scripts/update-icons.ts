import { readFile, writeFile } from 'node:fs/promises'
import { createRequire } from 'node:module'

interface IconLayer {
  path: string
  /** Line width. Layers without it are filled. */
  stroke?: number
  /** The background part of a two-tone icon. */
  soft?: boolean
}

type LucideNode = [tag: string, attributes: Record<string, string>][]
interface IconifySet {
  icons: Record<string, { body: string }>
}

const OUTPUT = new URL('../src/lib/edit/iconPacks.json', import.meta.url)
const { resolve } = createRequire(import.meta.url)
const readJson = async (path: string) => JSON.parse(await readFile(resolve(path), 'utf8'))

/** Every icon by its Lucide name, with the matching Phosphor and Pixelarticons names. */
const NAMES: Record<string, [phosphor: string, pixel: string]> = {
  antenna: ['broadcast', 'radio-signal'],
  'arrow-down': ['arrow-down', 'arrow-down'],
  'arrow-down-from-line': ['arrow-fat-line-down', 'arrow-bar-down'],
  'arrow-down-to-line': ['arrow-line-down', 'arrow-bar-down'],
  'arrow-left': ['arrow-left', 'arrow-left'],
  'arrow-right': ['arrow-right', 'arrow-right'],
  'arrow-up': ['arrow-up', 'arrow-up'],
  'arrow-up-from-line': ['arrow-fat-line-up', 'arrow-bar-up'],
  'audio-waveform': ['waveform', 'audio-waveform'],
  'battery-charging': ['battery-charging', 'battery-charging'],
  camera: ['video-camera', 'video'],
  'circle-dot': ['record', 'bullseye-arrow'],
  clock: ['clock', 'clock'],
  cog: ['gear', 'gear'],
  compass: ['compass', 'compass'],
  fan: ['fan', ''],
  fence: ['barricade', ''],
  flag: ['flag-checkered', 'flag'],
  gauge: ['gauge', 'speed-fast'],
  globe: ['globe', 'globe'],
  'hard-drive': ['hard-drives', 'server'],
  house: ['house', 'home'],
  'map-pin': ['map-pin', 'map-pin'],
  'map-pin-house': ['house-line', 'map-pin-home'],
  mountain: ['mountains', ''],
  'move-horizontal': ['arrows-horizontal', 'arrows-horizontal'],
  'move-vertical': ['arrows-vertical', 'arrows-vertical'],
  navigation: ['navigation-arrow', ''],
  plane: ['airplane-tilt', ''],
  power: ['power', 'power'],
  radar: ['airplane-in-flight', ''],
  'radio-tower': ['cell-tower', 'radio-tower'],
  'refresh-cw': ['arrows-clockwise', 'refresh'],
  'rotate-ccw': ['arrow-counter-clockwise', 'undo'],
  'rotate-cw': ['arrow-clockwise', 'redo'],
  route: ['path', ''],
  satellite: ['', ''],
  scaling: ['resize', 'expand'],
  sigma: ['sigma', ''],
  'sliders-horizontal': ['sliders-horizontal', 'sliders-horizontal'],
  split: ['arrows-split', 'git-branch'],
  thermometer: ['thermometer', 'thermometer'],
  timer: ['timer', ''],
  'trending-down': ['trend-down', 'trending-down'],
  'triangle-exclamation-point': ['warning', 'warning-diamond'],
  wifi: ['wifi-high', 'wifi'],
  wind: ['wind', 'wind'],
}

/** Drawings for the icons that the pixel set lacks, one character per 2×2 px. */
const PIXEL_DRAWINGS: Record<string, string> = {
  fan: `
    ..####......
    .#####......
    .####.......
    ..###...###.
    ...##.#####.
    .....##.####
    ####.##.....
    .#####.##...
    .###...###..
    .......####.
    ......#####.
    ......####..`,
  fence: `
    ............
    .#...#...#..
    ###.###.###.
    #.#.#.#.#.#.
    ############
    #.#.#.#.#.#.
    #.#.#.#.#.#.
    ############
    #.#.#.#.#.#.
    #.#.#.#.#.#.
    ###.###.###.
    ............`,
  mountain: `
    ............
    ............
    ....##......
    ...####.....
    ..##..##.#..
    ..#....###..
    .##.....###.
    .#.......##.
    ##........##
    #..........#
    ############
    ............`,
  navigation: `
    ..........##
    ........####
    ......####.#
    ....###...#.
    ..###.....#.
    ###......#..
    #####....#..
    ....##..#...
    .....#..#...
    .....#.#....
    .....###....
    .....##.....`,
  plane: `
    .....##.....
    .....##.....
    .....##.....
    ....####....
    ..########..
    ############
    ##..####..##
    .....##.....
    .....##.....
    ....####....
    ...######...
    ............`,
  radar: `
    ....####....
    ..##....##..
    .#........#.
    .#..##..#.#.
    #..#...#...#
    #.#...#....#
    #.#..##..#.#
    #..#....#..#
    .#..####..#.
    .#........#.
    ..##....##..
    ....####....`,
  route: `
    ............
    ........###.
    ........#.#.
    ..#######.#.
    .#......###.
    .#..........
    ..########..
    ..........#.
    .###......#.
    .#.#######..
    .#.#........
    .###........`,
  satellite: `
    ##..........
    ####........
    .####.......
    ..##..##....
    .....####...
    ....######..
    .....####...
    ..#...##..#.
    #..#....###.
    .#..#...####
    ..#.......##
    ...##.......`,
  sigma: `
    ............
    .##########.
    .#........#.
    ..#.........
    ...#........
    ....#.......
    ....#.......
    ...#........
    ..#.........
    .#........#.
    .##########.
    ............`,
  timer: `
    ....####....
    .....##.....
    ...######...
    ..#......#..
    .#...##...#.
    .#...##...#.
    .#...##...#.
    .#........#.
    .#........#.
    ..#......#..
    ...######...
    ............`,
}

/** The background circle would hide which way these arrows turn. */
const TURNING = /^(rotate|refresh)-/

/** Phosphor has no satellite. This one follows its 256 px grid. */
const SATELLITE = {
  body: 'M104 128L128 104L152 128L128 152Z',
  panels: 'M56 32L32 56L72 96L96 72ZM184 160L160 184L200 224L224 200Z',
  links: 'M84 84L116 116M140 140L172 172',
  signal: 'M40 176A40 40 0 0 0 80 216M40 136A80 80 0 0 0 120 216',
}

const phosphorSatellite = (style: 'bold' | 'fill' | 'duotone'): IconLayer[] => {
  const { body, panels, links, signal } = SATELLITE
  const stroke = style === 'bold' ? 24 : 16
  const outlines = [links, signal, body, panels].map((path) => ({ path, stroke }))

  if (style === 'bold') {
    return outlines
  }

  const shapes = [body, panels].map((path) => ({ path }))

  if (style === 'fill') {
    return [...shapes, ...outlines]
  }

  return [...shapes.map((shape) => ({ ...shape, soft: true })), ...outlines]
}

function lucideLayers(node: LucideNode): IconLayer[] {
  const path = node.map(([tag, attributes]) => {
    const get = (name: string) => Number(attributes[name] ?? 0)

    if (tag === 'path') {
      return attributes.d
    }

    if (tag === 'line') {
      return `M${get('x1')} ${get('y1')}L${get('x2')} ${get('y2')}`
    }

    if (tag === 'circle') {
      const r = get('r')

      return `M${get('cx') - r} ${get('cy')}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0Z`
    }

    if (tag === 'rect') {
      const r = get('rx') || get('ry')
      const [width, height] = [get('width') - 2 * r, get('height') - 2 * r]
      const corner = (x: number, y: number) => (r ? `a${r} ${r} 0 0 1 ${x} ${y}` : '')

      return `M${get('x') + r} ${get('y')}h${width}${corner(r, r)}v${height}${corner(-r, r)}h${-width}${corner(-r, -r)}v${-height}${corner(r, -r)}Z`
    }

    if (tag === 'polyline' || tag === 'polygon') {
      return `M${attributes.points}${tag === 'polygon' ? 'Z' : ''}`
    }

    throw new Error(`Unknown shape ${tag}`)
  })

  // Separate paths start with a relative "m" at times, so each one stays a layer of its own.
  return path.map((d) => ({ path: d, stroke: 2 }))
}

function iconifyLayers(set: IconifySet, name: string): IconLayer[] {
  const body = set.icons[name]?.body

  if (!body) {
    throw new Error(`No icon ${name}`)
  }

  const layers = [...body.matchAll(/<path([^>]*)>/g)].map(([, attributes]): IconLayer => {
    if (/fill-rule|stroke|transform/.test(attributes)) {
      throw new Error(`Cannot convert ${name}`)
    }

    const path = / d="([^"]*)"/.exec(attributes)![1]

    return attributes.includes('opacity') ? { path, soft: true } : { path }
  })

  if (/<(?!path|\/?g\b)/.test(body)) {
    throw new Error(`Cannot convert ${name}`)
  }

  return layers
}

function pixelLayers(drawing: string): IconLayer[] {
  const rows = drawing.trim().split(/\s+/)

  if (rows.length !== 12 || rows.some((row) => row.length !== 12)) {
    throw new Error('Not 12×12')
  }

  const path = rows
    .flatMap((row, y) =>
      [...row.matchAll(/#+/g)].map(({ 0: run, index }) => {
        const width = run.length * 2

        return `M${index * 2} ${y * 2}h${width}v2h${-width}Z`
      }),
    )
    .join('')

  return [{ path }]
}

const lucide: Record<string, LucideNode> = await readJson('lucide-static/icon-nodes.json')
const phosphor: IconifySet = await readJson('@iconify-json/ph/icons.json')
const pixel: IconifySet = await readJson('@iconify-json/pixelarticons/icons.json')

const pack = (size: number, layersOf: (name: string) => IconLayer[]) => ({
  size,
  icons: Object.fromEntries(Object.keys(NAMES).map((name) => [name, layersOf(name)])),
})

const phosphorPack = (style: 'bold' | 'fill' | 'duotone') =>
  pack(256, (name) =>
    name === 'satellite'
      ? phosphorSatellite(style)
      : iconifyLayers(phosphor, `${NAMES[name][0]}-${style}`).filter(
          ({ soft }) => !soft || !TURNING.test(name),
        ),
  )

const packs = {
  outline: pack(24, (name) => lucideLayers(lucide[name])),
  bold: phosphorPack('bold'),
  solid: phosphorPack('fill'),
  duotone: phosphorPack('duotone'),
  pixel: pack(24, (name) =>
    PIXEL_DRAWINGS[name] ? pixelLayers(PIXEL_DRAWINGS[name]) : iconifyLayers(pixel, NAMES[name][1]),
  ),
}

await writeFile(OUTPUT, `${JSON.stringify(packs)}\n`)
console.log(`Saved ${Object.keys(NAMES).length} icons in ${Object.keys(packs).length} packs`)
