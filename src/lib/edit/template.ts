import { glyphSymbols, arrowAngle, symbolCode, type Firmware } from '../symbols'

import {
  COMPASS_LETTER_HEIGHT,
  compassDrawing,
  DEFAULT_COMPASS,
  type CompassStyle,
} from './compasses'
import { crosshairDrawing, DEFAULT_CROSSHAIR, type CrosshairStyle } from './crosshairs'
import { DEFAULT_HORIZON, horizonDrawing, type HorizonStyle } from './horizons'
import {
  ARROW_ANGLES,
  arrowName,
  batteryName,
  drawLayers,
  drawPackIcon,
  mix,
  withoutColors,
  type IconLayer,
  type LayerOptions,
  type IconPack,
} from './iconPacks'
import {
  arrowLayers,
  BATTERY_LEVELS,
  batteryLayers,
  flapLayers,
  triangleLayers,
} from './packShapes'
import { UNIT_HEIGHT, UNIT_WIDTH } from './render'
import { drawLabel, type LabelStyle } from './text'

const CENTER_X = UNIT_WIDTH / 2
const CENTER_Y = UNIT_HEIGHT / 2
const CROSSHAIR_X = 36
const BASELINE = 27

const GREEN = '#33e04d'
const YELLOW = '#ffc02e'
const RED = '#ff2e2e'

export const NORTH_COLOR = RED

/** Where the icon is when there are words under it. */
export const CAPTIONED_ICON = { y: 13, size: 21 }

/** Where new fonts have the words under a picture. */
export const CAPTION_PLACE = { x: CENTER_X, top: 26, baseline: 33, capHeight: 7 }

export type Color = [red: number, green: number, blue: number]

export interface MarkStyles {
  crosshair?: CrosshairStyle
  horizon?: HorizonStyle
  compass?: CompassStyle
}

export interface Pen extends MarkStyles {
  context: CanvasRenderingContext2D
  text: LabelStyle
  color: string
  /** Needed for drawings that have icons. */
  icons?: IconPack
  /** Whether parts of the drawing may have a color of their own. */
  isColorful: boolean
  /** Whether drawings from outside keep their colors where the app would use one of its own. */
  keepsColors?: boolean
  /** Leaves out the letters of the compass. */
  isWithoutLetters?: boolean
}

type Draw = (pen: Pen) => void

interface Artwork {
  draw: Draw
  /** Set when the drawing comes from the icon pack. */
  isIcon?: boolean
  /** Set for drawings with a style of their own. The crosshair is the default one. */
  part?: keyof MarkStyles
  /** Which part of a drawing made of several glyphs this one is. */
  column: number
  row: number
  /** Set when the whole drawing is text that spans this many glyphs. */
  textColumns?: number
  /** Wordings to expect under the picture, which `draw` leaves out. New fonts use the first one. */
  captions?: string[]
  /** The same as text, for fonts that have no picture. */
  words?: Draw
  /** A letter with a tick mark above or below it. */
  letter?: string
  /** Color of the words in colorful fonts. */
  tint?: Color
}

/** Tells what belongs to a glyph by its offset within the symbol. */
type Art = (offset: number) => Artwork

const one =
  (draw: Draw): Art =>
  () => ({ draw, column: 0, row: 0 })

const series =
  (drawAt: (offset: number) => Draw): Art =>
  (offset) => ({
    draw: drawAt(offset),
    column: 0,
    row: 0,
  })

const picture =
  (columns: number, draw: Draw, firstColumn = 0): Art =>
  (offset) => ({
    draw,
    column: firstColumn + (offset % columns),
    row: Math.floor(offset / columns),
  })

const text =
  (draw: Draw): Art =>
  () => ({ draw, column: 0, row: 0, textColumns: 1 })

const wideText =
  (words: string, capHeight: number, column = 0): Art =>
  () => ({ draw: wide(2, words, capHeight), column, row: 0, textColumns: 2 })

const captioned =
  (name: string, ...captions: string[]): Art =>
  () => ({
    draw: iconAt(name, CENTER_X, CAPTIONED_ICON.y, CAPTIONED_ICON.size),
    isIcon: true,
    column: 0,
    row: 0,
    captions,
  })

const symbol =
  (draw: Draw): Art =>
  () => ({ draw, isIcon: true, column: 0, row: 0 })

const satellite =
  (column: number): Art =>
  () => ({ draw: iconAt('satellite', 26, CENTER_Y, 32), isIcon: true, column, row: 0 })

const all =
  (...draws: Draw[]): Draw =>
  (pen) =>
    draws.forEach((draw) => draw(pen))

const inColor =
  (color: string, draw: Draw): Draw =>
  (pen) => {
    const { context, isColorful } = pen

    if (!isColorful) {
      return draw(pen)
    }

    context.save()
    context.fillStyle = color
    context.strokeStyle = color
    draw({ ...pen, color, isColorful: false, keepsColors: true })
    context.restore()
  }

const label =
  (words: string, x: number, baseline: number, capHeight: number, maxWidth: number): Draw =>
  ({ context, text: style }) =>
    drawLabel(context, words, { ...style, capHeight, x, baseline, maxWidth })

const bar =
  (x: number, y: number, width: number, height: number): Draw =>
  ({ context }) =>
    context.fillRect(x, y, width, height)

const line =
  (points: [number, number][], lineWidth = 2, closed = false): Draw =>
  ({ context }) => {
    context.beginPath()
    points.forEach(([x, y]) => context.lineTo(x, y))

    if (closed) {
      context.closePath()
    }

    context.lineWidth = lineWidth
    context.lineCap = 'round'
    context.lineJoin = 'round'
    context.stroke()
  }

const shape =
  (points: [number, number][]): Draw =>
  ({ context }) => {
    context.beginPath()
    points.forEach(([x, y]) => context.lineTo(x, y))
    context.closePath()
    context.fill()
  }

const dot =
  (x: number, y: number, radius: number): Draw =>
  ({ context }) => {
    context.beginPath()
    context.arc(x, y, radius, 0, 2 * Math.PI)
    context.fill()
  }

const rotated =
  (degrees: number, draw: Draw): Draw =>
  (pen) => {
    const { context } = pen

    context.save()
    context.translate(CENTER_X, CENTER_Y)
    context.rotate((degrees * Math.PI) / 180)
    context.translate(-CENTER_X, -CENTER_Y)
    draw(pen)
    context.restore()
  }

const iconAt =
  (name: string, x: number, y: number, size: number): Draw =>
  ({ context, icons, isColorful, keepsColors }) => {
    if (!icons) {
      return
    }

    context.save()
    context.translate(x - size / 2, y - size / 2)
    context.scale(size / icons.size, size / icons.size)
    drawPackIcon(context, icons, name, isColorful, isColorful || keepsColors)
    context.restore()
  }

const icon = (name: string): Draw => iconAt(name, CENTER_X, CENTER_Y, 23)

const unit = (name: string): Draw => label(name, CENTER_X, BASELINE, 9, 22)

const fraction = (top: string, bottom: string): Draw =>
  all(label(top, CENTER_X, 16, 7, 22), bar(3, 18, 18, 1), label(bottom, CENTER_X, BASELINE, 7, 22))

const stacked = (top: string, bottom: string): Draw =>
  all(label(top, CENTER_X, 16.5, 8, 22), label(bottom, CENTER_X, BASELINE, 8, 22))

const wide = (columns: number, words: string, capHeight: number, baseline = BASELINE): Draw =>
  label(words, (columns * UNIT_WIDTH) / 2, baseline, capHeight, columns * UNIT_WIDTH - 4)

/** Matches the depth of the raised icons at their usual size. */
const SHAPE_DEPTH = 2.2

const packShape =
  (
    layersOf: (
      pack: IconPack,
      isColorful: boolean,
    ) => { layers: IconLayer[] } & Pick<LayerOptions, 'accent' | 'isUpright'>,
  ): Draw =>
  ({ context, icons, isColorful }) => {
    if (!icons) {
      return
    }

    const { layers, accent, isUpright } = layersOf(icons, isColorful)

    drawLayers(context, layers, {
      size: UNIT_HEIGHT,
      depth: icons.depth && SHAPE_DEPTH,
      accent: icons.accents && isColorful ? accent : undefined,
      isUpright,
    })
  }

/** Prefers the drawing of the icon pack, which `place` puts into the glyph. */
const drawnShape =
  (name: string, fallback: Draw, place?: (context: CanvasRenderingContext2D) => void): Draw =>
  (pen) => {
    const { context, icons, isColorful, keepsColors } = pen
    const layers = icons?.shapes?.[name]

    if (!layers) {
      return fallback(pen)
    }

    context.save()
    place?.(context)
    const shown = isColorful || keepsColors ? layers : withoutColors(layers)

    drawLayers(context, shown, { size: UNIT_HEIGHT })
    context.restore()
  }

export function batteryColor(level: number) {
  if (level > 2) {
    return GREEN
  }

  return level > 1 ? YELLOW : RED
}

const battery = (level: number): Draw => {
  const color = batteryColor(level)

  const draw = packShape(({ look }, isColorful) => ({
    layers: batteryLayers(look, level, isColorful ? color : undefined),
    accent: mix(color, 'black', 65),
  }))

  const drawn = drawnShape(batteryName(level), draw)

  return level === 0 ? inColor(RED, drawn) : drawn
}

const arrow = (degrees: number): Draw =>
  drawnShape(
    arrowName(degrees),
    packShape(({ look, accents, depth }) => ({
      layers: arrowLayers(look, degrees, Boolean(depth)),
      accent: accents?.['arrow-up'],
      isUpright: true,
    })),
  )

const flap = drawnShape(
  'flap',
  packShape(({ look, accents }) => ({
    layers: flapLayers(look),
    accent: accents?.plane,
  })),
)

const range = (count: number) => Array.from({ length: count }, (_, i) => i)

/** Drawings that every icon pack has in addition to its icons. */
export const PACK_SHAPES: Record<string, Draw> = {
  ...Object.fromEntries(
    range(BATTERY_LEVELS + 1).map((level) => [batteryName(level), battery(level)]),
  ),
  flap,
  ...Object.fromEntries(ARROW_ANGLES.map((degrees) => [arrowName(degrees), arrow(degrees)])),
}

const TRIANGLE_HEIGHT = 8

const triangleUp = (tip: number): Draw =>
  drawnShape(
    'vario-up',
    packShape(({ look }) => ({ layers: triangleLayers(look, tip, TRIANGLE_HEIGHT) })),
    (context) => context.translate(0, tip - 2),
  )

const triangleDown = (tip: number): Draw =>
  drawnShape(
    'vario-down',
    packShape(({ look }) => ({ layers: triangleLayers(look, tip, -TRIANGLE_HEIGHT) })),
    (context) => context.translate(0, tip - TRIANGLE_HEIGHT - 2),
  )

const chevrons = (count: number, degrees: number): Draw =>
  rotated(
    degrees,
    all(
      ...Array.from({ length: count }, (_, i) => {
        const tip = CENTER_Y - 3 + (i - (count - 1) / 2) * 8

        return line(
          [
            [4, tip + 7],
            [12, tip],
            [20, tip + 7],
          ],
          2.5,
        )
      }),
    ),
  )

/** Ticks are [center, isLong]. Ticks on the edge are completed by the neighboring glyph. */
const ticks = (...items: [y: number, isLong: boolean][]): Draw =>
  all(...items.map(([y, isLong]) => bar(isLong ? 5 : 8, y - 1, isLong ? 14 : 8, 2)))

const LONG = true
const SHORT = false

/** Steps are 4 units apart. Vertical glyphs are longer, so their pattern is stretched. */
const horizon =
  (isVertical: boolean) =>
  (offset: number): Artwork => ({
    draw: (pen) => {
      const { bars, thickness, dots, radius } = horizonDrawing(pen.horizon ?? DEFAULT_HORIZON)
      const across = offset * 4 + 2
      const center = isVertical ? CENTER_Y : CENTER_X

      const along = (position: number) =>
        center + position * (isVertical ? UNIT_HEIGHT / UNIT_WIDTH : 1)

      for (const [from, to] of bars) {
        const start = along(from)
        const length = along(to) - start
        const edge = across - thickness / 2

        if (isVertical) {
          bar(edge, start, thickness, length)(pen)
        } else {
          bar(start, edge, length, thickness)(pen)
        }
      }

      for (const position of dots) {
        if (isVertical) {
          dot(across, along(position), radius)(pen)
        } else {
          dot(along(position), across, radius)(pen)
        }
      }
    },
    part: 'horizon',
    column: 0,
    row: 0,
  })

const horizonBar = horizon(false)

const compassMark =
  (part: 'line' | 'middle' | 'point'): Draw =>
  ({ context, compass = DEFAULT_COMPASS }) =>
    context.fill(new Path2D(compassDrawing(compass)[part]))

const compassLine =
  (part: 'line' | 'middle'): Art =>
  () => ({ draw: compassMark(part), part: 'compass', column: 0, row: 0 })

const compassPoint = (letter: string, color?: string): Art => {
  const drawLetter: Draw = (pen) => {
    const { baseline } = compassDrawing(pen.compass ?? DEFAULT_COMPASS)

    if (!pen.isWithoutLetters) {
      label(letter, CENTER_X, baseline, COMPASS_LETTER_HEIGHT, 20)(pen)
    }
  }

  const draw = all(compassMark('point'), color ? inColor(color, drawLetter) : drawLetter)

  return () => ({
    draw,
    part: 'compass',
    column: 0,
    row: 0,
    letter,
  })
}

const progress = (fill: number, left: number, right: number): Draw =>
  all(
    bar(left, 8, right - left, 2),
    bar(left, 26, right - left, 2),
    fill > 0 ? inColor(GREEN, bar(left, 11, (right - left) * fill, 14)) : () => {},
  )

const crosshair =
  (style: CrosshairStyle): Draw =>
  (pen) => {
    const { context } = pen
    const { lines, thickness, fill, dot: radius } = crosshairDrawing(style)

    if (lines) {
      context.lineWidth = thickness
      context.lineCap = 'round'
      context.lineJoin = 'round'
      context.stroke(new Path2D(lines))
    }

    if (fill) {
      context.fill(new Path2D(fill))
    }

    if (radius) {
      dot(CROSSHAIR_X, CENTER_Y, radius)(pen)
    }
  }

const mainCrosshair =
  (column: number): Art =>
  () => ({
    draw: (pen) => crosshair(pen.crosshair ?? DEFAULT_CROSSHAIR)(pen),
    part: 'crosshair',
    column,
    row: 0,
  })

const gauge = (fill: number): Draw =>
  all(
    bar(6, 0, 2, UNIT_HEIGHT),
    bar(16, 0, 2, UNIT_HEIGHT),
    inColor(GREEN, bar(9, UNIT_HEIGHT * (1 - fill), 6, UNIT_HEIGHT * fill)),
  )

const signal = (level: number): Draw =>
  all(
    ...Array.from({ length: 4 }, (_, i) => {
      const height = 6 + i * 5
      const draw = bar(3 + i * 5, 28 - height, 3, height)

      return i < level ? inColor(GREEN, draw) : bar(3 + i * 5, 26, 3, 2)
    }),
  )

const dial =
  (offset: number): Draw =>
  (pen) => {
    const { context } = pen

    context.beginPath()
    context.ellipse(CENTER_X, CENTER_Y, 10, 7, 0, 0, 2 * Math.PI)
    context.lineWidth = 1.5
    context.stroke()
    const angle = ((offset * 30 + 90) * Math.PI) / 180
    const tip: [number, number] = [CENTER_X + Math.cos(angle) * 9, CENTER_Y + Math.sin(angle) * 6]

    inColor(GREEN, line([[CENTER_X, CENTER_Y], tip], 2.5))(pen)
  }

const toggle = (position: number): Draw =>
  all(
    line(
      [
        [7, 8],
        [17, 8],
        [17, 28],
        [7, 28],
      ],
      2,
      true,
    ),
    bar(9, 10 + position * 6, 6, 4),
  )

const crossed = (draw: Draw): Draw =>
  all(
    draw,
    inColor(
      RED,
      line(
        [
          [3, 6],
          [21, 30],
        ],
        2.5,
      ),
    ),
  )

/** Captions that existing INAV fonts use for the sensors. */
const TEMP_SENSORS = ['T1', 'ESC', 'VTX', 'MOT', 'BAT', 'EXT']

/** Drawings by firmware constant, without the SYM_ prefix. */
const COMMON: Record<string, Art> = {
  BLANK: one(() => {}),

  VOLT: text(unit('V')),
  AMP: text(unit('A')),
  WATT: text(unit('W')),
  KILOWATT: text(unit('kW')),
  MW: text(unit('mW')),
  MILLIOHM: text(unit('mΩ')),
  MAH: text(unit('mAh')),
  AH: text(unit('Ah')),
  WH: text(unit('Wh')),
  AH_KM: text(fraction('Ah', 'km')),
  AH_MI: text(fraction('Ah', 'mi')),
  AH_NM: text(fraction('Ah', 'NM')),
  WH_KM: text(fraction('Wh', 'km')),
  WH_MI: text(fraction('Wh', 'mi')),
  WH_NM: text(fraction('Wh', 'NM')),
  MAH_KM_0: wideText('mAh/km', 9),
  MAH_KM_1: wideText('mAh/km', 9, 1),
  MAH_MI_0: wideText('mAh/mi', 9),
  MAH_MI_1: wideText('mAh/mi', 9, 1),
  MAH_NM_0: wideText('mAh/NM', 9),
  MAH_NM_1: wideText('mAh/NM', 9, 1),
  AH_V_M_0: wideText('mAh/Vm', 9),
  AH_V_M_1: wideText('mAh/Vm', 9, 1),
  AH_V_FT_0: wideText('mAh/Vft', 9),
  AH_V_FT_1: wideText('mAh/Vft', 9, 1),
  M: text(unit('m')),
  KM: text(unit('km')),
  FT: text(unit('ft')),
  MI: text(unit('mi')),
  MILES: text(unit('mi')),
  NM: text(unit('NM')),
  KPH: text(fraction('km', 'h')),
  KMH: text(fraction('km', 'h')),
  MPH: text(fraction('mi', 'h')),
  KT: text(unit('kt')),
  KN: text(unit('kt')),
  MPS: text(fraction('m', 's')),
  MS: text(fraction('m', 's')),
  FTPS: text(fraction('ft', 's')),
  FTS: text(fraction('ft', 's')),
  FS: text(fraction('ft', 's')),
  FTSEC: text(fraction('ft', 's')),
  FTMIN: text(fraction('ft', 'min')),
  '100FTM': text(fraction('Hft', 'min')),
  '3D_KMH': text(fraction('3D', 'km/h')),
  '3D_MPH': text(fraction('3D', 'mph')),
  '3D_KT': text(fraction('3D', 'kt')),
  RPM: text(unit('rpm')),
  DPS: text(unit('°/s')),
  DB: text(unit('dB')),
  DBM: text(unit('dBm')),
  C: text(unit('°C')),
  F: text(unit('°F')),
  TEMP_C: text(unit('°C')),
  TEMP_F: text(unit('°F')),
  DEGREES_C: text(unit('°C')),
  DEGREES_F: text(unit('°F')),
  DEGREES: text(label('°', 8, 25, 16, 20)),
  DEGR: text(label('°', 8, 25, 16, 20)),
  ALT_M: captioned('mountain', 'm'),
  ALT_KM: captioned('mountain', 'km'),
  ALT_FT: captioned('mountain', 'ft'),
  ALT_KFT: captioned('mountain', 'kft'),
  DIST_M: text(stacked('DIS', 'm')),
  DIST_KM: text(stacked('DIS', 'km')),
  DIST_FT: text(stacked('DIS', 'ft')),
  DIST_MI: text(stacked('DIS', 'mi')),
  DIST_NM: text(stacked('DIS', 'NM')),

  BATT_FULL: (offset) => symbol(battery(BATTERY_LEVELS - offset))(offset),
  BATT_5: symbol(battery(5)),
  BATT_4: symbol(battery(4)),
  BATT_3: symbol(battery(3)),
  BATT_2: symbol(battery(2)),
  BATT_1: symbol(battery(1)),
  BATT_EMPTY: symbol(battery(0)),
  BATT_UNKNOWN: symbol(all(battery(0), label('?', CENTER_X, 25, 11, 9))),
  MAIN_BATT: symbol(all(battery(0), label('!', CENTER_X, 26, 13, 8))),
  PB_START: one(all(bar(20, 8, 2, 20), progress(0, 20, 24))),
  PB_FULL: one(progress(1, 0, 24)),
  PB_HALF: one(progress(0.5, 0, 24)),
  PB_EMPTY: one(progress(0, 0, 24)),
  PB_END: one(progress(0, 0, 24)),
  PB_CLOSE: one(all(bar(2, 8, 2, 20), progress(0, 0, 4))),

  RSSI: captioned('wifi', 'RSSI'),
  '2RSS': captioned('wifi', 'RSS2'),
  LQ: captioned('wifi', 'LQ', 'LINK'),
  LINK_QUALITY: captioned('wifi', 'LQ', 'LINK'),
  SNR: captioned('audio-waveform', 'SNR'),
  ANT: symbol(icon('radio-tower')),
  VTX_POWER: captioned('radio-tower', 'VTX'),
  RX_BAND: captioned('antenna', 'BAND'),
  RX_MODE: captioned('antenna', 'MODE'),
  TELEMETRY_0: one(bar(0, 17, UNIT_WIDTH, 1)),
  TELEMETRY_1: one(bar(0, 15, UNIT_WIDTH, 5)),
  ADSB: captioned('radar', 'ADSB'),

  SAT_L: satellite(0),
  SAT_R: satellite(1),
  HDP_L: wideText('HDOP', 10),
  HDP_R: wideText('HDOP', 10, 1),
  HDOP_L: wideText('HDOP', 10),
  HDOP_R: wideText('HDOP', 10, 1),
  LAT: captioned('globe', 'LAT'),
  LON: captioned('globe', 'LON'),
  GPS_LAT: captioned('globe', 'LAT'),
  GPS_LONG: captioned('globe', 'LON'),
  HOME: symbol(icon('house')),
  HOMEFLAG: symbol(icon('house')),
  HOME_NEAR: captioned('house', 'NEAR'),
  OVER_HOME: symbol(icon('map-pin-house')),
  HOME_DIST: text(unit('DIS')),
  DIST: symbol(icon('route')),
  TRIP_DIST: symbol(icon('route')),
  TOTAL_DISTANCE: symbol(icon('route')),
  TOTAL: symbol(icon('sigma')),
  ODOMETER: captioned('route', 'ODO'),
  SCALE: symbol(icon('scaling')),
  WAYPOINT: symbol(icon('map-pin')),
  WPNO: text(stacked('WP', 'No')),
  WPDIR: text(stacked('WP', 'Dir')),
  WPDST: text(stacked('WP', 'Dis')),
  XERR: captioned('split', 'ERR', 'TRACK'),
  CROSS_TRACK_ERROR: captioned('split', 'ERR', 'TRACK'),
  RADIUS: symbol(icon('circle-dot')),
  FENCE_ENABLED: symbol(inColor(GREEN, icon('fence'))),
  FENCE_DISABLED: symbol(crossed(icon('fence'))),

  HEADING: symbol(icon('compass')),
  GROUND_COURSE: symbol(icon('navigation')),
  AZIMUTH: text(unit('AZI')),
  HEADING_N: compassPoint('N', NORTH_COLOR),
  HEADING_S: compassPoint('S'),
  HEADING_E: compassPoint('E'),
  HEADING_W: compassPoint('W'),
  HEADING_LINE: compassLine('line'),
  HEADING_DIVIDED_LINE: compassLine('middle'),

  ALT: symbol(icon('mountain')),
  ALTITUDE: symbol(icon('mountain')),
  TERALT: captioned('mountain', 'TER'),
  TERRAIN_FOLLOWING: captioned('mountain', 'TF'),
  RNGFD: symbol(icon('arrow-down-to-line')),
  SPEED: symbol(icon('gauge')),
  AIR: text(stacked('Air', 'Spd')),
  ASPD: text(stacked('Air', 'Spd')),
  GSPD: text(stacked('Gnd', 'Spd')),
  WSPD: text(stacked('Wnd', 'Spd')),
  MIN_GROUND_SPEED: text(stacked('Min', 'Spd')),
  VSPD: symbol(icon('move-vertical')),
  WIND: symbol(icon('wind')),
  WIND_HORIZONTAL: symbol(icon('wind')),
  WIND_VERTICAL: symbol(rotated(90, icon('wind'))),
  UP: symbol(inColor(GREEN, triangleUp(20))),
  UP_UP: symbol(inColor(GREEN, all(triangleUp(6), triangleUp(20)))),
  DOWN: symbol(inColor(RED, triangleDown(16))),
  DOWN_DOWN: symbol(inColor(RED, all(triangleDown(16), triangleDown(30)))),
  VARIO_UP_1A: symbol(inColor(GREEN, triangleUp(20))),
  VARIO_UP_2A: symbol(inColor(GREEN, all(triangleUp(6), triangleUp(20)))),
  VARIO_DOWN_1A: symbol(inColor(RED, triangleDown(16))),
  VARIO_DOWN_2A: symbol(inColor(RED, all(triangleDown(16), triangleDown(30)))),
  ARROW_SMALL_UP: one(chevrons(2, 0)),
  ARROW_SMALL_DOWN: one(chevrons(2, 180)),
  ARROW_LEFT: symbol(icon('arrow-left')),
  ARROW_RIGHT: symbol(icon('arrow-right')),
  DECORATION: (offset) => symbol(arrow(offset * 45))(offset),

  ROLL: symbol(icon('refresh-cw')),
  ROLL_LEFT: symbol(icon('rotate-ccw')),
  ROLL_RIGHT: symbol(icon('rotate-cw')),
  ROLL_LEVEL: symbol(icon('move-horizontal')),
  ROLLL: symbol(icon('rotate-ccw')),
  ROLLR: symbol(icon('rotate-cw')),
  ROLL0: one(bar(7, 16.5, 10, 3)),
  PITCH: symbol(icon('move-vertical')),
  PITCH_UP: symbol(icon('arrow-up-from-line')),
  PITCH_DOWN: symbol(icon('arrow-down-from-line')),
  PTCHUP: symbol(icon('arrow-up')),
  PTCHDWN: symbol(icon('arrow-down')),
  PTCH0: one(bar(10.5, 8, 3, 20)),
  G: text(unit('G')),
  GFORCE: text(unit('G')),
  GFORCE_X: text(stacked('G', 'X')),
  GFORCE_Y: text(stacked('G', 'Y')),
  GFORCE_Z: text(stacked('G', 'Z')),
  GLIDESLOPE: symbol(icon('trending-down')),
  GLIDE_DIST: captioned('trending-down', 'DIS'),
  GLIDE_MINS: captioned('trending-down', 'MIN'),

  THR: symbol(icon('fan')),
  AUTO_THR0: text(unit('AUTO')),
  AUTO_THR1: symbol(icon('fan')),
  THR_GAUGE_EMPTY: one(gauge(0)),
  THR_GAUGE_HALF: one(gauge(0.5)),
  THR_GAUGE_FULL: one(gauge(1)),
  EFF: symbol(icon('cog')),
  FLAP: () => ({ ...symbol(flap)(0), captions: ['FLAP'], words: unit('Flap') }),
  ARMED: symbol(inColor(RED, icon('fan'))),
  DISARMED: symbol(crossed(icon('fan'))),
  SWITCH_INDICATOR_LOW: one(toggle(2)),
  SWITCH_INDICATOR_MID: one(toggle(1)),
  SWITCH_INDICATOR_HIGH: one(toggle(0)),

  TEMPERATURE: symbol(icon('thermometer')),
  TEMP: symbol(icon('thermometer')),
  BARO_TEMP: captioned('thermometer', 'BAR'),
  IMU_TEMP: captioned('thermometer', 'IMU'),
  ESC_TEMP: captioned('thermometer', 'ESC'),
  TEMP_SENSOR_FIRST: (offset) =>
    captioned('thermometer', `T${offset + 1}`, TEMP_SENSORS[offset])(0),

  CLK: symbol(icon('clock')),
  CLOCK: symbol(icon('clock')),
  ON_M: captioned('power', 'MIN'),
  ON_H: captioned('power', 'HR'),
  FLY: captioned('plane', 'MIN'),
  FLY_M: captioned('plane', 'MIN'),
  FLY_H: captioned('plane', 'HR'),
  FLIGHT_MINS_REMAINING: captioned('battery-charging', 'MIN'),
  FLIGHT_HOURS_REMAINING: captioned('battery-charging', 'HR'),
  FLIGHT_DIST_REMAINING: captioned('battery-charging', 'DIS'),
  PREV_LAP_TIME: captioned('timer', 'LAP'),
  CHECKERED_FLAG: symbol(icon('flag')),
  BBLOG: captioned('hard-drive', 'BB'),
  BLACKBOX: captioned('hard-drive', 'BB'),
  ALERT: symbol(inColor(YELLOW, icon('triangle-exclamation-point'))),
  PROFILE: symbol(icon('sliders-horizontal')),
  MAX: text(unit('MAX')),

  AH_BAR9_0: () => horizonBar(0),
  AH_BAR9_1: () => horizonBar(1),
  AH_BAR9_2: () => horizonBar(2),
  AH_BAR9_3: () => horizonBar(3),
  AH_BAR9_4: () => horizonBar(4),
  AH_BAR9_5: () => horizonBar(5),
  AH_BAR9_6: () => horizonBar(6),
  AH_BAR9_7: () => horizonBar(7),
  AH_BAR9_8: () => horizonBar(8),
  AH_H_START: horizonBar,
  AH_V_START: horizon(true),
  AH_CENTER_LINE: mainCrosshair(0),
  AH_CENTER_LINE_LEFT: mainCrosshair(0),
  AH_CENTER: mainCrosshair(1),
  AH_CENTER_LINE_RIGHT: mainCrosshair(2),
  AH_CH_LEFT: mainCrosshair(0),
  AH_CH_CENTER: mainCrosshair(1),
  AH_CH_RIGHT: mainCrosshair(2),
  AH_LEFT: one(chevrons(1, -90)),
  AH_RIGHT: one(chevrons(1, 90)),
  AH_DECORATION: one(ticks([0, SHORT], [18, LONG], [36, SHORT])),
  AH_DECORATION_MIN: series((offset) =>
    ticks(
      ...[-36, -18, 0, 18, 36].map((y): [number, boolean] => [
        y + ((offset * 6) % 36),
        Math.abs(y) === 18,
      ]),
    ),
  ),
  AH_DECORATION_UP: symbol(triangleUp(14)),
  AH_DECORATION_DOWN: symbol(triangleDown(22)),
  SIDEBAR_A: one(ticks([18, LONG], [36, SHORT])),
  SIDEBAR_B: one(ticks([6, SHORT], [24, LONG])),
  SIDEBAR_C: one(ticks([12, SHORT], [30, LONG])),
  SIDEBAR_D: one(ticks([0, SHORT], [18, SHORT], [36, LONG])),
  SIDEBAR_E: one(ticks([5, SHORT], [23, SHORT])),
  SIDEBAR_F: one(ticks([10, SHORT], [28, SHORT])),
  SIDEBAR_G: one(ticks([0, SHORT], [18, SHORT], [36, SHORT])),
  SIDEBAR_H: one(ticks([0, LONG], [18, SHORT], [36, SHORT])),
  SIDEBAR_I: one(ticks([6, LONG], [24, SHORT])),
  SIDEBAR_J: one(ticks([12, LONG], [30, SHORT])),
  SIDEBAR_R_ARROW: one(
    shape([
      [4, 10],
      [12, 18],
      [4, 26],
    ]),
  ),
  SIDEBAR_L_ARROW: one(
    shape([
      [20, 10],
      [12, 18],
      [20, 26],
    ]),
  ),
  AH_CH_TYPE3: picture(3, crosshair('circle')),
  AH_CH_TYPE4: picture(3, crosshair('brackets')),
  AH_CH_TYPE5: picture(3, crosshair('cross')),
  AH_CH_TYPE6: picture(3, crosshair('wings')),
  AH_CH_TYPE7: picture(3, crosshair('diagonal')),
  AH_CH_TYPE8: picture(
    3,
    all(
      line([
        [8, 18],
        [26, 18],
        [31, 26],
      ]),
      line([
        [41, 26],
        [46, 18],
        [64, 18],
      ]),
    ),
  ),
  ...Object.fromEntries(
    [0, 1, 2, 3, 4].map((part) => [
      `AH_CH_AIRCRAFT${part}`,
      picture(
        5,
        all(
          line([
            [6, 18],
            [50, 18],
            [60, 26],
            [70, 18],
            [114, 18],
          ]),
          line([
            [44, 6],
            [54, 18],
          ]),
          line([
            [76, 6],
            [66, 18],
          ]),
        ),
        part,
      ),
    ]),
  ),
  ...Object.fromEntries(
    Object.entries({ U: 0, R: 90, D: 180, L: 270 }).flatMap(([side, degrees]) =>
      [1, 2, 3].map((count) => [`HUD_ARROWS_${side}${count}`, one(chevrons(count, degrees))]),
    ),
  ),
  ...Object.fromEntries(
    [0, 1, 2, 3, 4].map((level) => [`HUD_SIGNAL_${level}`, one(signal(level))]),
  ),
  HUD_CARDINAL: series(dial),
  SERVO_PAN_IS_CENTRED: captioned('camera', 'PAN'),
  SERVO_PAN_IS_OFFSET_L: captioned('arrow-left', 'PAN'),
  SERVO_PAN_IS_OFFSET_R: captioned('arrow-right', 'PAN'),

  STICK_OVERLAY_CENTER: one(all(bar(11, 0, 2, 36), bar(0, 17, 24, 2))),
  STICK_OVERLAY_VERTICAL: one(bar(11, 0, 2, 36)),
  STICK_OVERLAY_HORIZONTAL: one(bar(0, 17, 24, 2)),
  STICK_OVERLAY_SPRITE_HIGH: one(dot(12, 6, 3)),
  STICK_OVERLAY_SPRITE_MID: one(dot(12, 18, 3)),
  STICK_OVERLAY_SPRITE_LOW: one(dot(12, 30, 3)),

  LOGO_START: picture(10, wide(10, 'YOUR LOGO', 34, 92)),
  PILOT_LOGO_LRG_START: picture(10, wide(10, 'PILOT', 50, 98)),
  PILOT_LOGO_SML_L: picture(3, wide(3, 'PILOT', 14)),
  PILOT_LOGO_SML_C: picture(3, wide(3, 'PILOT', 14), 1),
  PILOT_LOGO_SML_R: picture(3, wide(3, 'PILOT', 14), 2),
}

/** The official fonts have these words in the same colors. */
const TINT_GROUPS: [tint: Color, names: string][] = [
  [[142, 232, 238], 'AIR ASPD'],
  [[134, 226, 154], 'GSPD MIN_GROUND_SPEED'],
  [[238, 218, 134], 'WSPD'],
  [[16, 224, 224], 'VTX_POWER'],
  [
    [51, 224, 77],
    'RSSI 2RSS LQ LINK_QUALITY RX_BAND RX_MODE AUTO_THR0 G GFORCE GFORCE_X GFORCE_Y GFORCE_Z RPM ON_M ON_H FLY FLY_M FLY_H FLIGHT_MINS_REMAINING FLIGHT_HOURS_REMAINING FLIGHT_DIST_REMAINING',
  ],
]

const TINTS = Object.fromEntries(
  TINT_GROUPS.flatMap(([tint, names]) => names.split(' ').map((name) => [name, tint])),
)

const OVERRIDES: Record<Firmware, Record<string, Art>> = {
  betaflight: {
    // Betaflight names these markers after the side they stand on.
    AH_LEFT: one(chevrons(1, 90)),
    AH_RIGHT: one(chevrons(1, -90)),
    LOGO_START: picture(24, wide(24, 'YOUR LOGO', 60, 102)),
  },
  inav: {},
  ardupilot: {},
}

/** Finds the default look of an icon. Returns null when the firmware does not use the glyph. */
export function symbolArt(firmware: Firmware, index: number): Artwork | null {
  const [known] = glyphSymbols(firmware, index)

  if (!known) {
    return null
  }

  const angle = arrowAngle(firmware, symbolCode(firmware, index))

  if (angle !== null) {
    return symbol(arrow(angle))(0)
  }

  const [name, offset = '0'] = known.constant.replace(/^SYM_/, '').split(' + ')
  const art = (OVERRIDES[firmware][name] ?? COMMON[name])?.(Number(offset))

  return art ? { ...art, tint: TINTS[name] } : null
}

export function drawArtwork({ draw, column, row }: Artwork, pen: Pen) {
  pen.context.translate(-column * UNIT_WIDTH, -row * UNIT_HEIGHT)
  draw(pen)
}
