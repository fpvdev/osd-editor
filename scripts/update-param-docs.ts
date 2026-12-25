import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import type { ParamDocsFile, StoredDoc } from '../src/lib/ardupilot/docs.ts'
import { RENAMES } from '../src/lib/ardupilot/versions.ts'

const [source] = process.argv.slice(2)

if (!source) {
  console.error('Usage: npm run update-param-docs -- <path to ArduPilot>')
  process.exit(1)
}

const PARSER = resolve(source, 'Tools/autotest/param_metadata/param_parse.py')
const OUTPUT = fileURLToPath(new URL('../src/lib/ardupilot/docs.json', import.meta.url))

const VEHICLES = [
  { id: 'plane', folder: 'ArduPlane' },
  { id: 'copter', folder: 'ArduCopter' },
  { id: 'rover', folder: 'Rover' },
  { id: 'sub', folder: 'ArduSub' },
  { id: 'blimp', folder: 'Blimp' },
  { id: 'antennatracker', folder: 'AntennaTracker' },
]

interface SourceDoc {
  DisplayName: string
  Description: string
  Units?: string
  Range?: { low: string; high: string }
  Increment?: string
  Values?: Record<string, string>
  Bitmask?: Record<string, string>
  RebootRequired?: string
  ReadOnly?: string
  Volatile?: string
  Calibration?: string
}

const choices: [number, string][][] = []
const choiceIds = new Map<string, number>()

/** Many parameters share the same list, such as the functions of the servo outputs. */
function choicesId(values: Record<string, string> | undefined) {
  if (!values) {
    return undefined
  }

  const list = Object.entries(values)
    .map(([value, label]): [number, string] => [Number(value), label.trim()])
    .filter(([value]) => Number.isFinite(value))
    .toSorted(([a], [b]) => a - b)

  if (list.length === 0) {
    return undefined
  }

  const key = JSON.stringify(list)
  const id = choiceIds.get(key) ?? choices.push(list) - 1

  choiceIds.set(key, id)

  return id
}

const toNumber = (text: string | undefined) => {
  const value = Number(text)

  return text?.trim() && Number.isFinite(value) ? value : undefined
}

function pack(doc: SourceDoc): StoredDoc {
  const [min, max] = [toNumber(doc.Range?.low), toNumber(doc.Range?.high)]

  return {
    label: doc.DisplayName.trim(),
    text: doc.Description.trim(),
    units: doc.Units,
    range: min !== undefined && max !== undefined ? [min, max] : undefined,
    step: toNumber(doc.Increment),
    values: choicesId(doc.Values),
    bits: choicesId(doc.Bitmask),
    restart: doc.RebootRequired === 'True' || undefined,
    readOnly: doc.ReadOnly === 'True' || doc.Volatile === 'True' || undefined,
    calibration: doc.Calibration !== undefined || undefined,
  }
}

/** Units by name for each vehicle, without the parameters of the simulator. */
const unitsOf = ({ vehicles, params }: ParamDocsFile) =>
  new Map(
    vehicles.map((vehicle, index) => [
      vehicle,
      new Map(
        Object.entries(params).flatMap(([name, variants]) => {
          const variant = variants.find(([mask]) => (mask & (1 << index)) !== 0)

          return variant && !name.startsWith('SIM_') ? [[name, variant[1].units ?? '']] : []
        }),
      ),
    ]),
  )

/** Prints the lines with their vehicles. Names that differ only in numbers become one line. */
function printList(title: string, found: Map<string, Set<string>>) {
  if (found.size === 0) {
    return
  }

  const groups = new Map<string, string[]>()

  for (const [line, ids] of found) {
    const vehicles = ids.size === VEHICLES.length ? '' : `  [${[...ids].join(', ')}]`
    const key = line.replace(/\d+/g, '#') + vehicles

    groups.set(key, [...(groups.get(key) ?? []), line + vehicles])
  }

  console.log(`\n${title} (${found.size})`)

  for (const [key, lines] of groups) {
    console.log(`  ${lines.length === 1 ? lines[0] : `${key} x${lines.length}`}`)
  }
}

/** Shows what the table of renames in versions.ts can need. */
function report(before: ParamDocsFile, after: ParamDocsFile) {
  const gone = new Map<string, Set<string>>()
  const added = new Map<string, Set<string>>()
  const changed = new Map<string, Set<string>>()

  const add = (found: typeof gone, line: string, vehicle: string) =>
    found.set(line, (found.get(line) ?? new Set()).add(vehicle))

  const units = unitsOf(after)

  for (const [vehicle, old] of unitsOf(before)) {
    const current = units.get(vehicle)

    if (!current) {
      continue
    }

    const renames = RENAMES.filter(({ from, to }) => old.has(from) && current.has(to))
    const renamed = new Set(renames.flatMap(({ from, to }) => [from, to]))

    for (const [name, unit] of old) {
      const next = current.get(name)

      if (next === undefined) {
        if (!renamed.has(name)) {
          add(gone, name + (unit && `, ${unit}`), vehicle)
        }
      } else if (next !== unit) {
        add(changed, `${name}: ${unit || 'none'} -> ${next || 'none'}`, vehicle)
      }
    }

    for (const [name, unit] of current) {
      if (!Object.hasOwn(before.params, name) && !renamed.has(name)) {
        add(added, name + (unit && `, ${unit}`), vehicle)
      }
    }
  }

  console.log(`\nChanges from ${before.version} to ${after.version}`)

  if (gone.size + added.size + changed.size === 0) {
    console.log('  No names or units have changed.')
  }

  printList('Gone, and not in versions.ts', gone)
  printList('New', added)
  printList('Other units under the same name', changed)
}

const directory = await mkdtemp(join(tmpdir(), 'param-docs-'))
const params: Record<string, [vehicles: number, doc: StoredDoc][]> = {}

try {
  // The parser imports it for the XML output, which is not used here.
  await mkdir(join(directory, 'lxml'))
  await writeFile(join(directory, 'lxml/__init__.py'), 'etree = None\n')
  const env = { ...process.env, PYTHONPATH: directory, PYTHONDONTWRITEBYTECODE: '1' }

  for (const [index, { folder }] of VEHICLES.entries()) {
    const args = [PARSER, '--vehicle', folder, '--format', 'json']
    const result = spawnSync('python3', args, { cwd: directory, env, encoding: 'utf8' })

    if (result.status !== 0) {
      throw new Error(result.error?.message ?? result.stderr)
    }

    const groups: Record<string, Record<string, SourceDoc>> = JSON.parse(
      await readFile(join(directory, 'apm.pdef.json'), 'utf8'),
    )

    for (const [name, doc] of Object.values(groups).flatMap((group) => Object.entries(group))) {
      if (!doc.DisplayName) {
        continue
      }

      const packed = pack(doc)

      params[name] ??= []
      const variants = params[name]
      const same = variants.find(([, known]) => JSON.stringify(known) === JSON.stringify(packed))

      if (same) {
        same[0] |= 1 << index
      } else {
        variants.push([1 << index, packed])
      }
    }
  }
} finally {
  await rm(directory, { recursive: true })
}

const versionFile = await readFile(resolve(source, 'ArduPlane/version.h'), 'utf8')
const [, major, minor] = /FIRMWARE_VERSION (\d+),(\d+)/.exec(versionFile) ?? []

const file: ParamDocsFile = {
  version: `${major}.${minor}`,
  vehicles: VEHICLES.map(({ id }) => id),
  choices,
  params: Object.fromEntries(Object.entries(params).toSorted(([a], [b]) => (a < b ? -1 : 1))),
}

const before: ParamDocsFile | null = await readFile(OUTPUT, 'utf8').then(JSON.parse, () => null)

await writeFile(OUTPUT, `${JSON.stringify(file)}\n`)
console.log(`${Object.keys(params).length} parameters of ArduPilot ${file.version}`)

if (before) {
  report(before, file)
}
