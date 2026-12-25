import type { GlyphSet } from '../symbols'

import {
  arrowName,
  batteryName,
  drawPackIcon,
  loadIconPack,
  type IconPack,
  type IconStyle,
} from './iconPacks'
import { ICON_SIZE, loadIcons, strokeIcon } from './icons'
import { UNIT_HEIGHT, UNIT_WIDTH } from './render'
import { PACK_SHAPES } from './template'

export interface LibraryIcon {
  name: string
  width: number
  height: number
  /** Uses the fill and stroke colors of the context. */
  draw: (context: CanvasRenderingContext2D, isColorful: boolean) => void
  /** The same icon in other states: arrows by degrees and batteries by level. */
  states?: { kind: GlyphSet['kind']; at: (value: number) => LibraryIcon }
}

export interface IconLibrary {
  /** Shown before a search. */
  suggested: LibraryIcon[]
  all: LibraryIcon[]
}

const EXTRA_ICONS =
  'battery battery-full battery-low battery-charging zap plug wifi signal antenna radio-tower satellite house map-pin navigation compass route flag mountain gauge fan drone plane wind thermometer clock timer hourglass video camera circle-dot crosshair triangle-exclamation-point skull rocket heart star shield lock power cpu hard-drive activity arrow-up arrow-down move-vertical rotate-cw rotate-ccw'.split(
    ' ',
  )

const ARROW_DEGREES: Record<string, number> = {
  'arrow-up': 0,
  'arrow-right': 90,
  'arrow-down': 180,
  'arrow-left': 270,
}

function packIcon(pack: IconPack, name: string): LibraryIcon {
  const { size } = pack

  const icon: LibraryIcon = {
    name,
    width: size,
    height: size,
    draw: (context, isColorful) => drawPackIcon(context, pack, name, isColorful),
  }

  if (!(name in ARROW_DEGREES)) {
    return icon
  }

  const at = (degrees: number): LibraryIcon => ({
    ...icon,
    draw: (context, isColorful) => {
      context.translate(size / 2, size / 2)
      context.rotate(((degrees - ARROW_DEGREES[name]) * Math.PI) / 180)
      context.translate(-size / 2, -size / 2)
      icon.draw(context, isColorful)
    },
  })

  return { ...icon, states: { kind: 'arrow', at } }
}

function packShape(pack: IconPack, name: string): LibraryIcon {
  const icon: LibraryIcon = {
    name,
    width: UNIT_WIDTH,
    height: UNIT_HEIGHT,
    draw: (context, isColorful) => {
      const color = context.fillStyle as string
      const pen = { context, icons: pack, color, isColorful, text: { family: '' } }

      PACK_SHAPES[name](pen)
    },
  }

  if (name.startsWith('arrow-')) {
    const at = (degrees: number) => packShape(pack, arrowName(degrees))

    return { ...icon, states: { kind: 'arrow', at } }
  }

  if (name.startsWith('battery-level-')) {
    const at = (level: number) => packShape(pack, batteryName(level))

    return { ...icon, states: { kind: 'battery', at } }
  }

  return icon
}

const packIcons = (pack: IconPack): LibraryIcon[] => [
  ...Object.keys(pack.icons).map((name) => packIcon(pack, name)),
  ...Object.keys(PACK_SHAPES).map((name) => packShape(pack, name)),
]

/** The outline style also has everything from Lucide, which its icons come from. */
async function loadOutline(): Promise<IconLibrary> {
  const [pack, nodes] = await Promise.all([loadIconPack('outline'), loadIcons()])
  const own = packIcons(pack)
  const ownNames = new Set(own.map(({ name }) => name))

  const others = Object.entries(nodes)
    .filter(([name]) => !ownNames.has(name))
    .map(([name, node]) => ({
      name,
      width: ICON_SIZE,
      height: ICON_SIZE,
      draw: (context: CanvasRenderingContext2D) => strokeIcon(context, node),
    }))

  const extra = others.filter(({ name }) => EXTRA_ICONS.includes(name))

  return { suggested: [...own, ...extra], all: [...own, ...others] }
}

const libraries = new Map<IconStyle, Promise<IconLibrary>>()

export function loadIconLibrary(style: IconStyle): Promise<IconLibrary> {
  let library = libraries.get(style)

  if (!library) {
    library =
      style === 'outline'
        ? loadOutline()
        : loadIconPack(style).then((pack) => {
            const all = packIcons(pack)

            return { suggested: all, all }
          })

    libraries.set(style, library)
    library.catch(() => libraries.delete(style))
  }

  return library
}
