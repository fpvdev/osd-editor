import { writeFile } from 'node:fs/promises'

interface FirmwareSymbol {
  name: string
  code: number
  count: number
}

const RAW = 'https://raw.githubusercontent.com'
const OUTPUT = new URL('../src/lib/symbols/firmwareSymbols.json', import.meta.url)

const SOURCES = {
  betaflight: `${RAW}/betaflight/betaflight/master/src/main/drivers/osd_symbols.h`,
  inav: `${RAW}/iNavFlight/inav/master/src/main/drivers/osd_symbols.h`,
  ardupilot: `${RAW}/ArduPilot/ardupilot/master/libraries/AP_OSD/AP_OSD_Backend.h`,
  ardupilotDigits: `${RAW}/ArduPilot/ardupilot/master/libraries/AP_OSD/AP_OSD_Backend.cpp`,
}

// Range lengths that the firmware computes in code instead of declaring next to the symbol.
const BETAFLIGHT_COUNTS = { SYM_LOGO_START: 96 }
const INAV_COUNTS = { SYM_LOGO_START: 40, SYM_TEMP_SENSOR_FIRST: 6 }
const ARDUPILOT_COUNTS = { SYM_BATT_FULL: 7 }

const IGNORED = new Set([
  'SYM_NONE',
  'SYM_END_OF_FONT',
  'SYM_TEMP_SENSOR_LAST',
  'SYM_AH_DECORATION_MAX',
])

async function download(url: string) {
  const response = await fetch(url)

  if (!response.ok) {
    throw new Error(`${response.status} ${url}`)
  }

  return response.text()
}

function parseSymbols(source: string, pattern: RegExp, counts: Record<string, number>) {
  const symbols: FirmwareSymbol[] = []

  for (const [, name, value, comment = ''] of source.matchAll(pattern)) {
    if (IGNORED.has(name)) {
      continue
    }

    const code = parseInt(value, 16)
    const commentRange = /^\s*(\d+)\s*(?:-|to)\s*(\d+)/.exec(comment)

    const declaredCount = new RegExp(`\\b${name.replace(/_START$/, '_COUNT')}\\s*=\\s*(\\d+)`).exec(
      source,
    )

    const count =
      counts[name] ??
      (commentRange && Number(commentRange[2]) - code + 1) ??
      (name.endsWith('_START') && declaredCount ? Number(declaredCount[1]) : 1)

    symbols.push({ name, code, count })
  }

  if (symbols.length < 50) {
    throw new Error('The firmware source layout has changed.')
  }

  return symbols.sort((a, b) => a.code - b.code)
}

/** ArduPilot merges a decimal point into the digits around it by adding these offsets. */
function parsePackedDigits(source: string): FirmwareSymbol[] {
  return ['SYM_DIG_OFS_1', 'SYM_DIG_OFS_2'].map((name) => {
    const offset = new RegExp(`#define\\s+${name}\\s+(0x\\w+)`).exec(source)

    if (!offset) {
      throw new Error(`${name} is missing from the ArduPilot source.`)
    }

    return { name, code: '0'.charCodeAt(0) + parseInt(offset[1], 16), count: 10 }
  })
}

const DEFINE = /^#define\s+(SYM_\w+)\s+(0x[0-9a-f]+)\b[ \t]*(?:\/\/(.*))?/gim
const CONSTANT = /\buint8_t\s+(SYM_\w+)\s*=\s*(0x[0-9a-f]+)/gi

const [betaflight, inav, ardupilot, ardupilotDigits] = await Promise.all(
  Object.values(SOURCES).map(download),
)

const withoutBuildOptions = betaflight.replace(/^#if[\s\S]*?^#endif.*$/gm, '')

const symbols = {
  betaflight: parseSymbols(withoutBuildOptions, DEFINE, BETAFLIGHT_COUNTS),
  inav: parseSymbols(inav, DEFINE, INAV_COUNTS),
  ardupilot: [
    ...parseSymbols(ardupilot, CONSTANT, ARDUPILOT_COUNTS),
    ...parsePackedDigits(ardupilotDigits),
  ],
}

const lines = Object.entries(symbols).map(([firmware, list]) => {
  const rows = list.map((symbol) => `    ${JSON.stringify(symbol)}`)

  return `  "${firmware}": [\n${rows.join(',\n')}\n  ]`
})

await writeFile(OUTPUT, `{\n${lines.join(',\n')}\n}\n`)

console.log(
  Object.entries(symbols)
    .map(([name, list]) => `${name}: ${list.length}`)
    .join(', '),
)
