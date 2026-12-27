import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { ELEMENT_IDS, type ElementId } from '../src/lib/inav/elements.ts'
import { PLACE } from '../src/lib/osd/__tests__/frame.ts'

import { comparedElements, createScenario, type Scenario } from './osd-reference/inav.ts'
import { flatten } from './osd-reference/input.ts'
import { define, drawFrames, run } from './osd-reference/program.ts'

const [source, count = '10', output] = process.argv.slice(2)

if (!source) {
  console.error('Usage: npm run update-inav-reference -- <path to INAV> [scenarios]')
  process.exit(1)
}

const HARNESS = fileURLToPath(new URL('osd-reference', import.meta.url))
const REFERENCE = fileURLToPath(new URL('../src/lib/inav/reference.json', import.meta.url))
const FIRMWARE = fileURLToPath(new URL('../src/lib/inav/firmware.json', import.meta.url))
const VERSION = { major: 9, minor: 1, patch: 0 }

const SOURCES = [
  ...['bitarray', 'filter', 'maths', 'olc', 'printf', 'string_light', 'time', 'typeconversion'].map(
    (name) => `common/${name}`,
  ),
  ...['display', 'display_canvas', 'display_font_metadata'].map((name) => `drivers/${name}`),
  ...['osd_canvas', 'osd_common', 'osd_grid', 'osd_hud', 'osd_utils'].map((name) => `io/${name}`),
  ...['fc/runtime_config', 'io/displayport_msp_dji_compat', 'io/osd/custom_elements'],
]

function build(directory: string) {
  const program = join(directory, 'reference')
  const generated = join(directory, 'generated')
  const folders = ['src/main', 'src/main/target', 'src/main/target/SITL', 'lib/main/MAVLink']
  const { major, minor, patch } = VERSION

  const flags = [
    ...['-std=gnu11', '-funsigned-char', '-ffp-contract=off'],
    ...['-Xclang', '-cl-single-precision-constant'],
    ...define(['SITL_BUILD', 'USE_ESC_SENSOR']),
    ...['-DTARGET=SITL', `-D__TARGET__='"SITL"'`, `-D__REVISION__='""'`],
    `-DFC_VERSION_STRING='"${major}.${minor}.${patch}"'`,
    ...[`-DFC_VERSION_TYPE='""'`, `-DFC_VERSION_MAJOR=${major}`],
    ...[`-DFC_VERSION_MINOR=${minor}`, `-DFC_VERSION_PATCH_LEVEL=${patch}`],
    ...[...folders.map((path) => resolve(source, path)), generated].map((path) => `-I${path}`),
  ]

  const files = ['src/utils/settings.rb', 'src/main', 'src/main/fc/settings.yaml']

  run('ruby', [...files, '--use_host_gcc', '-o', generated], {
    cwd: source,
    env: { CFLAGS: flags.join(' '), TARGET: 'SITL', SETTINGS_CXX: 'clang++' },
  })

  run('clang', [
    ...flags.map((flag) => flag.replaceAll("'", '')),
    ...['-O1', '-w'],
    ...['inav.c', 'inav-stubs.c'].map((file) => join(HARNESS, file)),
    ...SOURCES.map((path) => resolve(source, `src/main/${path}.c`)),
    ...['-lm', '-o', program],
  ])

  return program
}

const draw = (id: ElementId, { x, y }: { x: number; y: number }) =>
  `draw ${ELEMENT_IDS.indexOf(id)} ${x} ${y}`

/** INAV remembers what it has drawn, so every scenario starts anew. */
function drawScenario(program: string, scenario: Scenario) {
  const { grid, settings, readings, together } = scenario
  const ids = comparedElements(scenario)

  const frames = drawFrames(program, [
    'begin',
    ...flatten({ grid, settings, ...readings, date: Date.parse(`${readings.date}Z`) }),
    'ready',
    ...ids.flatMap((id) => [draw(id, PLACE), 'print']),
    ...together.map((element) => draw(element.id, element)),
    'print',
  ])

  return {
    ...scenario,
    frames: Object.fromEntries(ids.map((id, i) => [id, frames[i]])),
    together: { elements: together, frame: frames.at(-1) },
  }
}

const directory = await mkdtemp(join(tmpdir(), 'inav-reference-'))

try {
  await mkdir(join(directory, 'generated'))

  const program = build(directory)

  const numbers = (name: string) => run(program, [name]).trim().split('\n').map(Number)
  const firmware = { layout: numbers('layout'), betaflightSymbols: numbers('symbols') }

  await writeFile(FIRMWARE, `${JSON.stringify(firmware)}\n`)

  const reference = Array.from({ length: Number(count) }, (_, i) =>
    drawScenario(program, createScenario(i + 1)),
  )

  await writeFile(output ?? REFERENCE, `${JSON.stringify(reference)}\n`)
} finally {
  await rm(directory, { recursive: true })
}
