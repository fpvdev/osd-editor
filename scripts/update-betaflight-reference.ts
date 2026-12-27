import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { ELEMENT_IDS } from '../src/lib/betaflight/elements.ts'
import { PLACE } from '../src/lib/osd/__tests__/frame.ts'

import { createScenario, isCompared } from './osd-reference/betaflight.ts'
import { flatten } from './osd-reference/input.ts'
import { define, drawFrames, run } from './osd-reference/program.ts'

const [source, count = '10', output] = process.argv.slice(2)

if (!source) {
  console.error('Usage: npm run update-betaflight-reference -- <path to Betaflight> [scenarios]')
  process.exit(1)
}

const HARNESS = fileURLToPath(new URL('osd-reference/betaflight.c', import.meta.url))
const REFERENCE = fileURLToPath(new URL('../src/lib/betaflight/reference.json', import.meta.url))

const FEATURES = [
  ...['ACC', 'ADC_INTERNAL', 'BLACKBOX', 'DSHOT', 'DSHOT_TELEMETRY', 'ESC_SENSOR'],
  ...['GPS_LAP_TIMER', 'GPS_PLUS_CODES', 'OSD', 'OSD_ADJUSTMENTS', 'OSD_HD', 'OSD_NAV_MAP'],
  ...['OSD_PROFILES', 'OSD_STICK_OVERLAY', 'PERSISTENT_STATS', 'PITOT', 'POSITION_HOLD'],
  ...['PROFILE_NAMES', 'RANGEFINDER', 'RTC_TIME', 'RX_LINK_QUALITY_INFO'],
  ...['RX_LINK_UPLINK_POWER', 'RX_RSNR', 'RX_RSSI_DBM', 'VARIO', 'VTX_COMMON'],
].map((name) => `USE_${name}`)

const SOURCES = [
  ...['filter', 'maths', 'printf', 'time', 'typeconversion', 'vector'].map((name) => {
    return `src/main/common/${name}.c`
  }),
  ...['drivers/display', 'fc/runtime_config', 'osd/osd', 'osd/osd_warnings'].map((name) => {
    return `src/main/${name}.c`
  }),
  'lib/main/google/olc/olc.c',
]

function build(directory: string) {
  const program = join(directory, 'reference')
  const folders = ['src/test/unit', 'src/test', 'src/main', 'lib/main/google/olc']

  run('clang', [
    ...['-std=gnu99', '-O1', '-w', '-ffp-contract=off', '-DUNIT_TEST'],
    ...define(FEATURES),
    ...['-DENABLE_FLIGHT_PLAN=1', '-DENABLE_OSD_CUSTOM_TEXT=1'],
    ...folders.map((path) => `-I${resolve(source, path)}`),
    HARNESS,
    ...SOURCES.map((path) => resolve(source, path)),
    ...['-lm', '-o', program],
  ])

  return program
}

const directory = await mkdtemp(join(tmpdir(), 'betaflight-reference-'))

try {
  const program = build(directory)
  const ids = ELEMENT_IDS.filter(isCompared)
  const scenarios = Array.from({ length: Number(count) }, (_, i) => createScenario(i + 1))

  const frames = drawFrames(
    program,
    scenarios.flatMap(({ settings, readings, type }) => [
      'begin',
      ...flatten({ settings, ...readings, date: Date.parse(`${readings.date}Z`) }),
      'ready',
      ...ids.map((id) => `draw ${ELEMENT_IDS.indexOf(id)} ${PLACE.x} ${PLACE.y} ${type}`),
    ]),
  )

  const reference = scenarios.map((scenario, i) => ({
    ...scenario,
    frames: Object.fromEntries(ids.map((id, element) => [id, frames[i * ids.length + element]])),
  }))

  await writeFile(output ?? REFERENCE, `${JSON.stringify(reference)}\n`)
} finally {
  await rm(directory, { recursive: true })
}
