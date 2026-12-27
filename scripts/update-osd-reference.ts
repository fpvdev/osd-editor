import { spawnSync } from 'node:child_process'
import { copyFile, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { createScenario, type Scenario } from './osd-reference/scenarios.ts'

const [source, count = '10', output] = process.argv.slice(2)

if (!source) {
  console.error('Usage: npm run update-osd-reference -- <path to ArduPilot> [frames] [output]')
  process.exit(1)
}

const LIBRARIES = resolve(source, 'libraries')
const HARNESS = fileURLToPath(new URL('osd-reference', import.meta.url))
const LIB = fileURLToPath(new URL('../src/lib/ardupilot', import.meta.url))

const OSD_SOURCES = ['', '_Backend', '_Screen', '_Setting', '_MAX7456', '_MSP_DisplayPort'].map(
  (name) => `AP_OSD/AP_OSD${name}.cpp`,
)

const HELPER_SOURCES = [
  'AP_OLC/AP_OLC.cpp',
  ...['ftoa_engine', 'print_vprintf', 'utoa_invert'].map((name) => `AP_HAL/utility/${name}.cpp`),
]

const TYPES = ['none', 'int8', 'int16', 'int32', 'float']

// Drawn only by the older MSP OSD of DJI goggles, never over DisplayPort.
const DJI_ELEMENTS = ['CRSSHAIR', 'HOMEDIST', 'HOMEDIR', 'POWER', 'CELLVOLT', 'BATTBAR', 'ARMING']

function run(command: string, args: string[], input = '') {
  const result = spawnSync(command, args, { input, encoding: 'utf8', maxBuffer: 2 ** 30 })

  if (result.status !== 0) {
    throw new Error(result.error?.message ?? result.stderr)
  }

  return result.stdout
}

/** Every header outside of the OSD code is replaced with the fake sensors. */
async function writeFakeHeaders(directory: string) {
  const folders = ['AP_OSD', 'AP_OLC', 'AP_HAL/utility']

  for (const folder of folders) {
    for (const file of await readdir(join(LIBRARIES, folder))) {
      if (!/\.(h|cpp)$/.test(file)) {
        continue
      }

      const text = await readFile(join(LIBRARIES, folder, file), 'utf8')

      for (const [, header] of text.matchAll(/#include <([A-Z]\w+\/\w+\.h)>/g)) {
        if (/^AP_(OSD|OLC)\//.test(header)) {
          continue
        }

        await mkdir(dirname(join(directory, header)), { recursive: true })
        await writeFile(join(directory, header), '#include "fake.h"\n')
      }
    }
  }
}

async function build(directory: string) {
  const program = join(directory, 'reference')

  await writeFakeHeaders(directory)

  run('c++', [
    ...['-std=c++17', '-O1', '-w', '-ffp-contract=off', '-include', 'fake.h'],
    ...[HARNESS, directory, LIBRARIES].map((path) => `-I${path}`),
    join(HARNESS, 'main.cpp'),
    ...[...OSD_SOURCES, ...HELPER_SOURCES].map((path) => join(LIBRARIES, path)),
    ...['-o', program],
  ])

  return program
}

async function readFirmware(program: string) {
  const lines = run(program, ['firmware'])
    .trim()
    .split('\n')
    .map((line) => line.split(' '))

  const table = (name: string) =>
    lines
      .find(([key]) => key === name)!
      .slice(1)
      .map(Number)

  const header = await readFile(join(LIBRARIES, 'AP_OSD/AP_OSD_Screen.cpp'), 'utf8')
  const names = [...header.matchAll(/^#define SYM_(\w+) (\d+)$/gm)].map(([, name]) => name)

  const symbols = (name: string) => {
    const codes = table(name)

    if (codes.length !== names.length) {
      throw new Error('The symbol tables do not match.')
    }

    return Object.fromEntries(names.map((symbol, i) => [symbol, codes[i]]))
  }

  return {
    params: lines
      .filter(([kind, name]) => kind === 'param' && !/^OSD[2-4]_/.test(name))
      .map(([, name, type, value]) => ({ name, type: TYPES[Number(type)], value: Number(value) })),
    symbols: {
      ardupilot: symbols('ardupilot'),
      betaflight: symbols('betaflight'),
      inav: table('inav'),
    },
  }
}

const toInput = ({ params, sensors, isBlinkHidden, video }: Scenario) => [
  'begin',
  ...Object.entries(params).map(([name, value]) =>
    name === 'MSP_OPTIONS' ? `sensor mspOptions ${value}` : `param ${name} ${value}`,
  ),
  ...Object.entries(sensors).map(([name, value]) => `sensor ${name} ${value}`),
  ['draw', isBlinkHidden ? 'hidden' : 'shown', video].join(' '),
]

/** The fonts for analog video, by the number in OSD_FONT. */
async function copyFonts() {
  const fonts = join(LIBRARIES, 'AP_OSD/fonts')
  const files = (await readdir(fonts)).filter((file) => /^font\d\.bin$/.test(file))

  await Promise.all(files.map((file) => copyFile(join(fonts, file), join(LIB, 'fonts', file))))
}

const directory = await mkdtemp(join(tmpdir(), 'osd-reference-'))

try {
  const program = await build(directory)
  const firmware = await readFirmware(program)

  await writeFile(join(LIB, 'firmware.json'), `${JSON.stringify(firmware)}\n`)
  await copyFonts()

  const elements = firmware.params
    .map(({ name }) => /^OSD1_(\w+)_EN$/.exec(name)?.[1])
    .filter((id) => id !== undefined && !DJI_ELEMENTS.includes(id)) as string[]

  const scenarios = Array.from({ length: Number(count) }, (_, i) => createScenario(i + 1, elements))

  const frames = run(program, [], `${scenarios.flatMap(toInput).join('\n')}\n`)
    .split('end\n')
    .slice(0, -1)
    .map((frame) => frame.split('\n').filter((line) => /[^ ]$/.test(line)))

  const reference = scenarios.map((scenario, i) => ({ ...scenario, writes: frames[i] }))

  await writeFile(output ?? join(LIB, 'reference.json'), `${JSON.stringify(reference)}\n`)
} finally {
  await rm(directory, { recursive: true })
}
