import { FontError } from '../font/types'

import { COMPASS_LETTER_HEIGHT, COMPASSES, type CompassDrawing } from './compasses'
import { CROSSHAIRS, type CrosshairDrawing } from './crosshairs'
import { HORIZONS, type HorizonDrawing } from './horizons'
import {
  ARROW_ANGLES,
  arrowName,
  batteryName,
  DRAWN_ICON_SIZE,
  loadIconPack,
  type IconDrawings,
  type IconLayer,
  type IconPack,
} from './iconPacks'
import {
  arrowLayers,
  BATTERY_LEVELS,
  batteryLayers,
  flapLayers,
  triangleLayers,
} from './packShapes'
import { batteryColor } from './template'

/** What an assistant can draw. The answer is data for the app, never code or markup. */
export interface AiTask<Drawing> {
  title: string
  subject: string
  file: string
  /** An example of what to ask for. */
  wish: string
  /** What the picture for the user has to show. */
  preview: string
  /** How to color that picture. */
  paint?: string
  /** The rules, the format and the drawings of the app as examples. */
  guide: () => Promise<string>
  read: (data: Record<string, unknown>) => Drawing
}

const PATH = /^\s*M[MLHVCSQTAZ\d\s.,e+-]*$/i
const COLOR = /^#(?:[\da-f]{3}){1,2}$/i
const MAX_PATH_LENGTH = 6000
const MAX_PARTS = 24
const LOOKS: IconPack['look'][] = ['outline', 'bold', 'solid', 'duotone', 'pixel']

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function readPath(value: unknown, name: string): string {
  if (value === undefined || value === null || value === '') {
    return ''
  }

  if (typeof value !== 'string' || value.length > MAX_PATH_LENGTH || !PATH.test(value)) {
    throw new FontError(`“${name}” is not an SVG path.`)
  }

  return value
}

function readNumber(value: unknown, name: string, min: number, max: number, missing: number) {
  if (value === undefined || value === null) {
    return missing
  }

  if (typeof value !== 'number') {
    throw new FontError(`“${name}” is not a number.`)
  }

  return Math.min(max, Math.max(min, value))
}

function readList(value: unknown, name: string): unknown[] {
  if (value === undefined || value === null) {
    return []
  }

  if (!Array.isArray(value)) {
    throw new FontError(`“${name}” is not a list.`)
  }

  return value.slice(0, MAX_PARTS)
}

const listExamples = (drawings: Record<string, { label: string }>) =>
  Object.values(drawings)
    .map(({ label, ...drawing }) => `${label}: ${JSON.stringify(drawing)}`)
    .join('\n')

export const CROSSHAIR_TASK: AiTask<CrosshairDrawing> = {
  title: 'crosshair',
  subject: 'a crosshair',
  file: 'crosshair.json',
  wish: 'A thin circle with a gap at the bottom',
  preview: 'the crosshair, at least 5 times larger than its canvas',
  guide:
    async () => `The canvas is 72 wide and 36 high, with the center at 36,18. Keep everything inside x 4–68 and y 3–33, and keep the drawing symmetrical around the center. It is shown over live video at about 108×54 pixels, so use few, simple shapes.

The JSON has these fields. All of them are optional, but at least one shape is needed:
- "lines": SVG path data that is stroked with round caps
- "thickness": width of the lines, 1–4, usually 2
- "fill": SVG path data that is filled
- "dot": radius of a dot in the center, 0–5

Examples:
${listExamples(CROSSHAIRS)}`,
  read: (data) => {
    const drawing = {
      lines: readPath(data.lines, 'lines'),
      thickness: readNumber(data.thickness, 'thickness', 0.5, 6, 2),
      fill: readPath(data.fill, 'fill'),
      dot: readNumber(data.dot, 'dot', 0, 12, 0),
    }

    if (!drawing.lines && !drawing.fill && !drawing.dot) {
      throw new FontError('There is no crosshair in this file.')
    }

    return drawing
  },
}

export const HORIZON_TASK: AiTask<HorizonDrawing> = {
  title: 'horizon',
  subject: 'an artificial horizon line',
  file: 'horizon.json',
  wish: 'Two dots and a short dash between them',
  preview: 'the piece repeated 6 times side by side, so that I see the whole line',
  guide:
    async () => `The line is one small piece that is repeated side by side. The piece is 24 wide, and positions are measured from its center, from -12 to 12. Bars that reach -14 and 14 join into a line without gaps.

The JSON has these fields. At least one bar or dot is needed:
- "bars": list of [from, to] positions
- "thickness": height of the bars, 1–6
- "dots": list of positions
- "radius": radius of the dots, 1–4

Examples:
${listExamples(HORIZONS)}`,
  read: (data) => {
    const position = (value: unknown, name: string) => readNumber(value, name, -14, 14, 0)

    const bars = readList(data.bars, 'bars').map((bar): [number, number] => {
      if (!Array.isArray(bar) || bar.length !== 2) {
        throw new FontError('“bars” is not a list of [from, to] pairs.')
      }

      const [from, to] = bar.map((value) => position(value, 'bars'))

      return [Math.min(from, to), Math.max(from, to)]
    })

    const dots = readList(data.dots, 'dots').map((value) => position(value, 'dots'))

    if (bars.length + dots.length === 0) {
      throw new FontError('There is no horizon in this file.')
    }

    return {
      bars,
      thickness: readNumber(data.thickness, 'thickness', 0.5, 8, 2),
      dots,
      radius: readNumber(data.radius, 'radius', 0.5, 6, 2),
    }
  },
}

export const COMPASS_TASK: AiTask<CompassDrawing> = {
  title: 'compass',
  subject: 'a compass tape',
  file: 'compass.json',
  wish: 'Small triangles that point down at the letters',
  preview:
    'the tape with the tiles letter N, line, middle, line, letter E side by side, with the letters written in',
  guide:
    async () => `The tape is a row of tiles, and each tile is 24 wide and 36 high. It goes: letter, line, middle, line, letter and so on. The app writes the letters N, E, S and W itself, ${COMPASS_LETTER_HEIGHT} high and centered at x 12. Never draw letters.

The JSON has these fields. The paths are SVG path data that is filled, not stroked, so draw a line as a thin rectangle that is about 2 wide:
- "line": the small mark between a letter and the middle
- "middle": the larger mark halfway between two letters
- "point": what is drawn together with a letter without touching it, or an empty string
- "baseline": y of the bottom of the letters, 20–33

Shapes that go from x -2 to 26 join into a line without gaps.

Examples:
${listExamples(COMPASSES)}`,
  read: (data) => {
    const drawing = {
      line: readPath(data.line, 'line'),
      middle: readPath(data.middle, 'middle'),
      point: readPath(data.point, 'point'),
      baseline: readNumber(data.baseline, 'baseline', 16, 35, 26),
    }

    if (!drawing.line && !drawing.middle && !drawing.point) {
      throw new FontError('There is no compass in this file.')
    }

    return drawing
  },
}

function readColor(value: unknown) {
  if (typeof value !== 'string' || !COLOR.test(value)) {
    return undefined
  }

  return value.length === 4
    ? `#${[...value.slice(1)].map((digit) => digit + digit).join('')}`
    : value
}

function readLayer(value: unknown, name: string): IconLayer {
  if (!isObject(value)) {
    throw new FontError(`The icon “${name}” has a part without a path.`)
  }

  const path = readPath(value.path, name)

  if (!path) {
    throw new FontError(`The icon “${name}” has a part without a path.`)
  }

  const stroke = readNumber(value.stroke, `${name} stroke`, 0, 8, 0)
  const color = readColor(value.color)

  return {
    path,
    ...(stroke > 0 && { stroke }),
    ...(value.soft === true && { soft: true }),
    ...(color && { color }),
  }
}

/** The direction arrow with its sides, which always go straight down. */
function raisedArrow(degrees: number): IconLayer[] {
  const [{ path }] = arrowLayers('solid', degrees, true)

  const lowered = (distance: number) =>
    path.replace(/ (-?[\d.]+)/g, (_, y) => ` ${Number((Number(y) + distance).toFixed(2))}`)

  return [
    { path: lowered(3), color: '#14507a' },
    { path: lowered(1.5), color: '#14507a' },
    { path, color: '#35b6ff' },
  ]
}

/** Shows how to use colors, which the icons of the outline pack do not have. */
const COLORED_ICONS: Record<string, IconLayer[]> = {
  house: [
    { path: 'M13.5 3.5L23 12H20.5V22.5H6.5V12H4Z', color: '#5a2a14' },
    { path: 'M5 10.5H19V21H5Z', color: '#ffd84d' },
    { path: 'M12 2L22 11H2Z', color: '#e2452f' },
    { path: 'M10 14H14V21H10Z', color: '#7a3d1d' },
  ],
  'arrow-up': [
    { path: 'M13.5 3.5L22 12.5H17.5V22.5H9.5V12.5H5Z', color: '#14507a' },
    { path: 'M12 2L20.5 11H16V21H8V11H3.5Z', color: '#35b6ff' },
    { path: 'M12 4.8L7.2 9.8', stroke: 1.5, color: '#c4ecff' },
  ],
  [arrowName(0)]: raisedArrow(0),
  [arrowName(67.5)]: raisedArrow(67.5),
  [arrowName(180)]: raisedArrow(180),
}

/** The shapes that the app draws itself unless an assistant has done it. */
const SHAPES: Record<string, IconLayer[]> = {
  ...Object.fromEntries(
    ARROW_ANGLES.map((degrees) => [arrowName(degrees), arrowLayers('outline', degrees, true)]),
  ),
  ...Object.fromEntries(
    Array.from({ length: BATTERY_LEVELS + 1 }, (_, level) => [
      batteryName(level),
      batteryLayers('outline', level, batteryColor(level)).filter(({ path }) => path),
    ]),
  ),
  flap: flapLayers('outline'),
  'vario-up': triangleLayers('outline', 2, 8),
  'vario-down': triangleLayers('outline', 10, -8),
}

let iconNames: Set<string> | undefined

export const ICONS_TASK: AiTask<IconDrawings> = {
  title: 'icon style',
  subject: 'a set of icons in one style',
  file: 'icons.json',
  wish: 'Rounded, playful icons with thick lines',
  preview: 'all icons in a grid with their names',
  paint:
    'Use the "color" of every layer that has one, and white for the layers without it. Put the icons',
  guide: async () => {
    const pack = await loadIconPack('outline')
    const icons = { ...pack.icons, ...SHAPES }

    iconNames = new Set(Object.keys(icons))

    return `Every icon is drawn on a ${DRAWN_ICON_SIZE}×${DRAWN_ICON_SIZE} canvas, from 1 to 23 on both axes, except for a few that are listed below. It is shown over live video at only about 35×35 pixels, so use bold, simple shapes and no small details. Keep the meaning of every icon and the direction of every arrow, and draw all ${iconNames.size} of them in the same style.

These icons are special:
- "${arrowName(0)}" to "${arrowName(ARROW_ANGLES.at(-1)!)}" are ${ARROW_ANGLES.length} views of one arrow that shows the way home and spins as the drone turns. It is one solid object that lies flat on the ground and turns around its vertical axis, while the camera stays behind and above it. Do not just rotate a flat picture: draw every view in perspective. At 0 degrees the arrow points away from the camera, so it is foreshortened and its tip is smaller. At 90 it points right and is seen from the side. At 180 it points at the camera, so its tip is larger. The degrees go clockwise. If the arrow has thickness, its sides always go straight down on the screen, in every view. The size, colors and light stay the same, so that the views play like a smooth animation. The canvas is 24 wide and 36 high, with the center of the arrow at 12,18. Calculate the points instead of guessing them
- "${batteryName(0)}" to "${batteryName(BATTERY_LEVELS)}" are the same upright battery, from empty to full. The canvas is 24 wide and 36 high. The charge has to be easy to tell at a glance
- "flap" is a wing with its flap down. The canvas is 24 wide and 36 high, but stay between y 4 and 21, since a word is written below
- "vario-up" and "vario-down" are small marks for climbing and sinking. The canvas is 24 wide and 12 high, and the app can put two of them on top of each other

The JSON has these fields:
- "look": the style that is closest to yours: ${LOOKS.map((look) => `"${look}"`).join(', ')}. The app uses it for the icons that you leave out
- "icons": for every name, a list of layers from back to front

A layer has these fields:
- "path": SVG path data
- "stroke": width of the line. Leave it out to fill the path
- "color": a color with six digits, like "#2fc24a". A layer without it is white
- "soft": true for the darker background part of an icon in white and gray. Not needed in layers with a color

The icons can be colorful or plain, and what I want above decides it. If I ask for colors, give a "color" to every layer, use several bright colors in every icon and do not make a white or gray set. If I ask for 3D, put a darker shape for the sides behind the face, moved to the bottom right, and add a small light highlight.

A few colorful 3D icons, only to show how colors work:
${JSON.stringify(COLORED_ICONS)}

Here is one complete plain set, to show the names and what every icon means. Only its batteries have colors, but yours can have them. Use the same names:
{"look":"outline","icons":${JSON.stringify(icons)}}`
  },
  read: (data) => {
    const found = Object.entries(isObject(data.icons) ? data.icons : {}).filter(
      ([name, layers]) => (!iconNames || iconNames.has(name)) && readList(layers, name).length > 0,
    )

    if (found.length === 0) {
      throw new FontError('There are no icons in this file.')
    }

    return {
      look: LOOKS.find((look) => look === data.look) ?? 'outline',
      icons: Object.fromEntries(
        found.map(([name, layers]) => [
          name,
          readList(layers, name).map((layer) => readLayer(layer, name)),
        ]),
      ),
    }
  },
}

export const buildPrompt = (
  task: Pick<AiTask<unknown>, 'subject' | 'file' | 'preview' | 'paint'>,
  guide: string,
  wish: string,
): string => {
  const { subject, file, preview, paint = 'Draw it in white' } = task

  return `Draw ${subject} for the on-screen display (OSD) of FPV drone goggles. Make a new alternative to the examples below, not a copy of one of them.

What I want: ${wish.trim() || 'something original that is easy to read in flight'}

${guide}

Answer in this order:
1. Show me the result as a picture that I can see right in this chat, for example a rendered SVG or PNG: ${preview}. ${paint} on a dark background, from exactly the same data as in the JSON.
2. Give me the JSON as a file named ${file} that I can download. If you cannot create files, put only the JSON in a separate code block.
3. Ask me what to change. After every change, show the new picture and give me the whole JSON again.`
}

function parseObject(text: string) {
  try {
    const data: unknown = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1))

    return isObject(data) ? data : null
  } catch {
    return null
  }
}

/** Finds the JSON even when there is a picture or other text around it. The last one wins. */
export function readAnswer<Drawing>({ read }: Pick<AiTask<Drawing>, 'read'>, text: string) {
  const blocks = [...text.matchAll(/```[^\n]*\n(.*?)```/gs)].map(([, code]) => code)

  for (const candidate of [...blocks.reverse(), text]) {
    const data = parseObject(candidate)

    if (data) {
      return read(data)
    }
  }

  throw new FontError('There is no JSON in the answer.')
}
