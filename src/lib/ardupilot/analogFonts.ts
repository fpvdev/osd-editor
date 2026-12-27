import { loadAnalogFont } from '../font/analog'

/** Copied from ArduPilot by `npm run update-osd-reference`. */
const FILES = import.meta.glob<string>('./fonts/*.bin', {
  query: '?url',
  import: 'default',
  eager: true,
})

/** By the value of OSD_FONT. */
export const ANALOG_FONTS = [
  { id: 0, label: 'Clarity' },
  { id: 1, label: 'Clarity medium' },
  { id: 2, label: 'Betaflight style' },
  { id: 3, label: 'Bold' },
  { id: 4, label: 'Digital' },
]

/** ArduPilot also takes the first font instead of an unknown one. */
export const loadFont = (id: number) =>
  loadAnalogFont(FILES[`./fonts/font${id}.bin`] ?? FILES['./fonts/font0.bin'])
