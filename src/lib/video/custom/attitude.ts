import type { Values } from '../../values'

import { lastPlace, type CustomGroup } from './customGroup'
import { gaugeGrid, gaugeSize, placeGauge } from './gauge'
import { ATTITUDE_STYLES, createAttitudePainter } from './paintAttitude'
import {
  backgroundSetting,
  checkSetting,
  colorSetting,
  opacitySetting,
  readColor,
  resetLook,
} from './settings'

const ID = 'CUSTOM_ATTITUDE'

const SIZE = 'CUSTOM_ATTITUDE_SIZE'
const COLOR = 'CUSTOM_ATTITUDE_COLOR'
const LINES = 'CUSTOM_ATTITUDE_LINES'
const SKY = 'CUSTOM_ATTITUDE_SKY'
const SKY_OPACITY = 'CUSTOM_ATTITUDE_SKY_OPACITY'
const GROUND = 'CUSTOM_ATTITUDE_GROUND'
const GROUND_OPACITY = 'CUSTOM_ATTITUDE_GROUND_OPACITY'
const BACKGROUND = 'CUSTOM_ATTITUDE_BACKGROUND'
const OPACITY = 'CUSTOM_ATTITUDE_OPACITY'
const STYLE = 'CUSTOM_ATTITUDE_STYLE'
const SHADOW = 'CUSTOM_ATTITUDE_SHADOW'

/** What a reset gives back. The size stays. */
const USUAL_LOOK = {
  [STYLE]: 0,
  [COLOR]: 0xffd60a,
  [LINES]: 0xffffff,
  [SKY]: 0x2f80d0,
  [SKY_OPACITY]: 90,
  [GROUND]: 0x7a5232,
  [GROUND_OPACITY]: 90,
  [BACKGROUND]: 0x000000,
  [OPACITY]: 50,
  [SHADOW]: 1,
}

function readLook(values: Values) {
  const read = (name: keyof typeof USUAL_LOOK) => values.get(name) ?? USUAL_LOOK[name]

  return {
    style: (ATTITUDE_STYLES[read(STYLE)] ?? ATTITUDE_STYLES[0]).id,
    hasShadow: read(SHADOW) === 1,
    color: readColor(read(COLOR)),
    lines: readColor(read(LINES)),
    sky: { color: readColor(read(SKY)), opacity: read(SKY_OPACITY) },
    ground: { color: readColor(read(GROUND)), opacity: read(GROUND_OPACITY) },
    background: { color: readColor(read(BACKGROUND)), opacity: read(OPACITY) },
  }
}

export const ATTITUDE: CustomGroup = {
  labels: { [ID]: 'Attitude indicator' },
  shared: [SIZE, ...Object.keys(USUAL_LOOK)],
  sizeOf: (values, display) => gaugeGrid(values, SIZE, display),

  /** In the lower right corner. */
  usualPlace: (values, _, display) => lastPlace(gaugeGrid(values, SIZE, display), display),

  settings(values, display) {
    const { style, color, lines, sky, ground, background, hasShadow } = readLook(values)
    const hasFill = style !== 'lines'

    const ring = backgroundSetting({ color: BACKGROUND, opacity: OPACITY }, background)

    const fills = [
      colorSetting(SKY, {
        part: 'sky',
        name: 'Color of the sky',
        label: 'Sky',
        value: sky.color,
        opacity: opacitySetting(SKY_OPACITY, 'Opacity of the sky', sky.opacity),
      }),
      colorSetting(GROUND, {
        part: 'ground',
        name: 'Color of the ground',
        label: 'Ground',
        value: ground.color,
        opacity: opacitySetting(GROUND_OPACITY, 'Opacity of the ground', ground.opacity),
      }),
    ]

    return {
      reset: resetLook(values, USUAL_LOOK),
      choices: [
        {
          name: 'Style',
          label: 'Style',
          options: ATTITUDE_STYLES,
          value: style,
          change: (id) => [[STYLE, ATTITUDE_STYLES.findIndex((option) => option.id === id)]],
        },
      ],
      icons: [],
      checks: [],
      size: gaugeSize(ATTITUDE, values, SIZE, display),
      colors: [
        colorSetting(COLOR, {
          part: 'wings',
          name: 'Color of the aircraft',
          label: 'Aircraft',
          value: color,
        }),
        colorSetting(LINES, {
          part: 'ticks',
          name: 'Color of the lines',
          label: 'Lines',
          value: lines,
        }),
        ...(hasFill ? fills : []),
        ...(style === 'round' ? [ring] : []),
      ],
      toggles: hasFill ? [] : [checkSetting(SHADOW, 'Shadow', hasShadow)],
    }
  },

  isInLog: ({ horizon }) => horizon !== null,

  createPainter(values, _, display, { flight }) {
    const paint = createAttitudePainter(readLook(values), flight.horizon!)

    return { paint: placeGauge(paint, gaugeGrid(values, SIZE, display), display) }
  },
}
