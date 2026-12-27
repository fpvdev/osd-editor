import { gridLabel, NO_SETTINGS, type NumberSetting, type OsdSettings } from '../osd/model'
import { FIRMWARES, type Firmware } from '../symbols'
import type { Changes } from '../values'

import { OUTPUT, RESOLUTIONS, SYMBOL_OPTIONS, symbolSet } from './goggles'
import { param, type Params } from './params'

const UNITS = [
  { id: '0', label: 'Metric' },
  { id: '1', label: 'Imperial' },
  { id: '2', label: 'SI' },
  { id: '3', label: 'Aviation' },
]

const OUTPUTS = [
  { id: String(OUTPUT.displayPort), label: 'HD goggles, DisplayPort' },
  { id: String(OUTPUT.analog), label: 'Analog video, MAX7456' },
]

const OPTIONS = [
  { bit: 0, label: 'Join the decimal point with a digit' },
  { bit: 4, label: 'Hide the crosshair of the horizon' },
  { bit: 6, label: 'Aviation style horizon' },
  { bit: 2, label: 'Inverted roll of the horizon' },
  { bit: 1, label: 'Wind arrow shows where the wind comes from' },
  { bit: 5, label: 'Arrows for Betaflight fonts' },
  { bit: 3, label: 'Miles start at 5280 ft instead of 10000 ft' },
  { bit: 7, label: 'Radio mode before the link quality' },
]

interface NumberInfo extends Omit<NumberSetting, 'value' | 'change'> {
  /** Only some builds have it. */
  isCustom?: boolean
}

const NUMBERS: NumberInfo[] = [
  { name: 'OSD_W_BATVOLT', label: 'Battery, V', min: 0, max: 100, isInteger: false },
  { name: 'OSD_W_AVGCELLV', label: 'Cell, V', min: 0, max: 100, isInteger: false },
  { name: 'OSD_W_RESTVOLT', label: 'Resting battery, V', min: 0, max: 100, isInteger: false },
  { name: 'OSD_W_ACRVOLT', label: 'Resting cell, V', min: 0, max: 100, isInteger: false },
  { name: 'OSD_W_RSSI', label: 'RSSI', min: -128, max: 100 },
  { name: 'OSD_W_LQ', label: 'Link quality, %', min: 0, max: 100, isCustom: true },
  { name: 'OSD_W_SNR', label: 'Signal to noise, dB', min: -20, max: 10, isCustom: true },
  { name: 'OSD_W_NSAT', label: 'Satellites', min: 1, max: 30 },
  { name: 'OSD_W_TERR', label: 'Terrain, m', min: -1, max: 3000 },
  { name: 'OSD_W_STALL', label: 'Stall margin, %', min: -1, max: 100, isCustom: true },
  { name: 'OSD_CELL_COUNT', label: 'Cells in the battery', min: -1, max: 50 },
  { name: 'OSD_MSG_TIME', label: 'Message time, s', min: 1, max: 20 },
]

const ANALOG_NUMBERS: NumberInfo[] = [
  { name: 'OSD_H_OFFSET', label: 'Horizontal offset', min: 0, max: 63 },
  { name: 'OSD_V_OFFSET', label: 'Vertical offset', min: 0, max: 31 },
]

const setText =
  (name: string) =>
  (value: string): Changes => [[name, Number(value)]]

function changeSymbols(params: Params, firmware: Firmware): Changes {
  const others = param(params, 'MSP_OPTIONS') & ~(SYMBOL_OPTIONS.betaflight | SYMBOL_OPTIONS.inav)
  const added = firmware === 'ardupilot' ? 0 : SYMBOL_OPTIONS[firmware]

  return [['MSP_OPTIONS', others | added]]
}

export function osdSettings(params: Params, isAnalog: boolean): OsdSettings {
  const options = param(params, 'OSD_OPTIONS')
  const numbers = isAnalog ? [...NUMBERS, ...ANALOG_NUMBERS] : NUMBERS

  const symbols = {
    name: 'MSP_OPTIONS',
    label: 'Symbols for the font of',
    options: FIRMWARES,
    value: symbolSet(params),
    change: (value: string) => changeSymbols(params, value as Firmware),
  }

  return {
    choices: [
      {
        name: 'OSD_TYPE',
        label: 'Output',
        options: OUTPUTS,
        value: String(param(params, 'OSD_TYPE')),
        placeholder: `OSD_TYPE ${param(params, 'OSD_TYPE')}`,
        change: setText('OSD_TYPE'),
      },
      {
        name: 'OSD_UNITS',
        label: 'Units',
        options: UNITS,
        value: String(param(params, 'OSD_UNITS')),
        change: setText('OSD_UNITS'),
      },
      ...(isAnalog ? [] : [symbols]),
    ],
    numbers: numbers
      .filter(({ name, isCustom }) => !isCustom || params.has(name))
      .map(({ isCustom: _, ...info }) => ({
        ...info,
        value: Number(param(params, info.name).toPrecision(6)),
        change: (value) => [[info.name, value]],
      })),
    checks: OPTIONS.map(({ bit, label }) => ({
      name: 'OSD_OPTIONS',
      label,
      value: (options & (1 << bit)) !== 0,
      change: () => [['OSD_OPTIONS', options ^ (1 << bit)]],
    })),
  }
}

const RESOLUTION_OPTIONS = RESOLUTIONS.map((grid, i) => ({
  id: String(i),
  label: `${i}: ${gridLabel(grid)}`,
}))

export function screenSettings(params: Params, screen: number, isAnalog: boolean): OsdSettings {
  const enableName = `OSD${screen}_ENABLE`
  const resolutionName = `OSD${screen}_TXT_RES`

  const resolution = {
    name: resolutionName,
    label: 'Grid for the goggles',
    options: RESOLUTION_OPTIONS,
    value: String(param(params, resolutionName)),
    note: `${resolutionName}. DJI and Walksnail ignore it, HDZero and wtfos change the grid. Value 3 needs ArduPilot 4.8, except for wtfos.`,
    change: setText(resolutionName),
  }

  return {
    ...NO_SETTINGS,
    checks: [
      {
        name: enableName,
        label: `Use screen ${screen}`,
        value: param(params, enableName) !== 0,
        change: (isOn) => [[enableName, isOn ? 1 : 0]],
      },
    ],
    choices: isAnalog ? [] : [resolution],
  }
}
