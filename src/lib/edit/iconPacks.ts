export interface IconLayer {
  path: string
  /** Line width. Layers without it are filled. */
  stroke?: number
  /** The background part of a two-tone icon. */
  soft?: boolean
  /** Replaces the color of the icon. */
  color?: string
}

interface IconSet {
  size: number
  icons: Record<string, IconLayer[]>
}

export interface IconPack extends IconSet {
  /** How to draw the shapes that are not in the set. */
  look: 'outline' | 'bold' | 'solid' | 'duotone' | 'pixel'
  /** Colors of the background parts. */
  accents?: Record<string, string>
  /** Thickness of raised icons. */
  depth?: number
  /** Drawings to use instead of the shapes that the app draws itself. */
  shapes?: Record<string, IconLayer[]>
}

export const ICON_PACKS = [
  { id: 'raised', label: '3D' },
  { id: 'raised-color', label: '3D color' },
  { id: 'color', label: 'Color' },
  { id: 'duotone', label: 'Two-tone' },
  { id: 'solid', label: 'Solid' },
  { id: 'bold', label: 'Bold' },
  { id: 'outline', label: 'Outline' },
  { id: 'pixel', label: 'Pixel' },
] as const

export type IconPackId = (typeof ICON_PACKS)[number]['id']

export const DEFAULT_ICON_STYLE: IconPackId = 'raised'

export const DRAWN_ICON_SIZE = 24

/** Clockwise from up. */
export const ARROW_ANGLES = Array.from({ length: 16 }, (_, step) => step * 22.5)
export const arrowName = (degrees: number) => `arrow-${degrees}-degrees`
export const batteryName = (level: number) => `battery-level-${level}`
const SHAPE = /^(arrow-[\d.]+-degrees|battery-level-\d|flap|vario-up|vario-down)$/

/** Icons and shapes from outside of the app. The app draws those that are missing. */
export interface IconDrawings {
  look: IconPack['look']
  icons: Record<string, IconLayer[]>
}

export type IconStyle = IconPackId | IconDrawings

const GREEN = '#2fc24a'
const CYAN = '#24a8d8'
const ORANGE = '#f08a24'
const RED = '#e23b3b'
const GRAY = '#7c8794'

const ACCENT_GROUPS: Record<string, string> = {
  [GREEN]:
    'antenna wifi radio-tower audio-waveform battery-charging house map-pin-house mountain route power refresh-cw rotate-ccw rotate-cw circle-dot scaling',
  [CYAN]:
    'globe satellite wind camera compass navigation move-horizontal move-vertical arrow-up arrow-down arrow-left arrow-right arrow-down-from-line arrow-up-from-line arrow-down-to-line split trending-down sliders-horizontal sigma',
  [ORANGE]: 'triangle-exclamation-point fence gauge clock timer plane radar',
  [RED]: 'thermometer map-pin',
  [GRAY]: 'cog fan flag hard-drive',
}

const ACCENTS = Object.fromEntries(
  Object.entries(ACCENT_GROUPS).flatMap(([color, names]) =>
    names.split(' ').map((name) => [name, color]),
  ),
)

/** Thicker sides would hide the gaps in icons made of thin lines. */
const DEPTH = 24
const DEPTH_STEPS = 8

let packs: Promise<Record<string, IconSet>> | undefined

export async function loadIconPack(style: IconStyle): Promise<IconPack> {
  packs ??= import('./iconPacks.json').then((module) => module.default)
  packs.catch(() => (packs = undefined))
  const loaded = await packs

  if (typeof style === 'object') {
    const { look, icons: drawn } = style
    const icons = { ...loaded.outline.icons }
    const shapes: Record<string, IconLayer[]> = {}

    for (const [name, layers] of Object.entries(drawn)) {
      if (SHAPE.test(name)) {
        shapes[name] = layers
      } else {
        icons[name] = layers
      }
    }

    return { size: DRAWN_ICON_SIZE, look, icons, shapes }
  }

  switch (style) {
    case 'color':
      return { ...loaded.duotone, look: 'duotone', accents: ACCENTS }
    case 'raised':
      return { ...loaded.solid, look: 'solid', depth: DEPTH }
    case 'raised-color':
      return { ...loaded.duotone, look: 'duotone', accents: ACCENTS, depth: DEPTH }
    default:
      return { ...loaded[style], look: style }
  }
}

const SOFT_OPACITY = 0.5

function paint(context: CanvasRenderingContext2D, { path, stroke }: IconLayer) {
  const shape = new Path2D(path)

  if (stroke) {
    context.lineWidth = stroke
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.stroke(shape)
  } else {
    context.fill(shape)
  }
}

function setPaint(context: CanvasRenderingContext2D, color: string | CanvasGradient) {
  context.fillStyle = color
  context.strokeStyle = color
}

export const mix = (color: string, other: string, percent: number) =>
  `color-mix(in srgb, ${other} ${percent}%, ${color})`

/** Draws the sides as a trail of copies, then a face that is lit from the top left. */
function drawRaised(
  context: CanvasRenderingContext2D,
  layers: IconLayer[],
  { size, depth = 0, accent, isUpright }: LayerOptions,
) {
  const color = context.fillStyle as string

  const lit = (base: string) => {
    const gradient = context.createLinearGradient(0, 0, size, size)

    gradient.addColorStop(0.1, mix(base, 'white', 45))
    gradient.addColorStop(0.5, base)
    gradient.addColorStop(0.9, mix(base, 'black', 20))

    return gradient
  }

  // The sides keep their direction on screen, even when the icon itself is turned.
  const { a, b } = context.getTransform()
  const direction = (isUpright ? Math.PI / 2 : Math.PI / 4) - Math.atan2(b, a)
  const x = Math.cos(direction) * depth * Math.SQRT2
  const y = Math.sin(direction) * depth * Math.SQRT2
  const scale = 1 - depth / size

  context.save()
  context.translate((depth - x) / 2, (depth - y) / 2)
  context.scale(scale, scale)
  setPaint(context, mix(accent ?? color, 'black', 55))

  for (let step = DEPTH_STEPS; step > 0; step--) {
    context.save()
    context.translate((x * step) / DEPTH_STEPS / scale, (y * step) / DEPTH_STEPS / scale)
    layers.forEach((layer) => paint(context, layer))
    context.restore()
  }

  const background = accent ?? mix(color, 'black', 40)

  for (const layer of layers) {
    setPaint(context, lit(layer.color ?? (layer.soft ? background : color)))
    paint(context, layer)
  }

  context.restore()
}

export interface LayerOptions {
  /** Side of the box that the layers are drawn in. */
  size: number
  depth?: number
  /** Color of the background parts. */
  accent?: string
  /** Puts the sides straight below the face instead of at the bottom right. */
  isUpright?: boolean
}

/** Uses the fill and stroke colors of the context. */
export function drawLayers(
  context: CanvasRenderingContext2D,
  layers: IconLayer[],
  options: LayerOptions,
) {
  const { accent } = options

  if (options.depth) {
    return drawRaised(context, layers, options)
  }

  for (const layer of layers) {
    context.save()

    if (layer.color) {
      setPaint(context, layer.color)
    } else if (layer.soft && accent) {
      context.fillStyle = accent
    } else if (layer.soft) {
      // Darkened instead of see-through, since HDZero has no translucency.
      const { fillStyle } = context

      context.fillStyle = '#000000'
      paint(context, layer)
      context.fillStyle = fillStyle
      context.globalAlpha = SOFT_OPACITY
    }

    paint(context, layer)
    context.restore()
  }
}

/** Tells the sides and shadows from the face when an icon loses its own colors. */
function isDark(color: string) {
  const [red, green, blue] = [1, 3, 5].map((start) => parseInt(color.slice(start, start + 2), 16))

  return 0.3 * red + 0.59 * green + 0.11 * blue < 100
}

export const withoutColors = (layers: IconLayer[]): IconLayer[] =>
  layers.map(({ color, ...layer }) => (color && isDark(color) ? { ...layer, soft: true } : layer))

export function drawPackIcon(
  context: CanvasRenderingContext2D,
  { size, icons, accents, depth }: IconPack,
  name: string,
  isColorful: boolean,
  keepsColors = isColorful,
) {
  const accent = isColorful ? accents?.[name] : undefined
  const layers = keepsColors ? icons[name] : withoutColors(icons[name])

  drawLayers(context, layers, { size, depth, accent })
}
