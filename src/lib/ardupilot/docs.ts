export type Choice = [value: number, label: string]

interface DocBase {
  label: string
  text: string
  units?: string
  range?: [min: number, max: number]
  step?: number
  /** The new value works only after a restart. */
  restart?: boolean
  /** The firmware sets it on its own. */
  readOnly?: boolean
  /** It belongs to the sensors of one vehicle. */
  calibration?: boolean
}

/** Lists of values and bits are numbers of lists that several parameters share. */
export interface StoredDoc extends DocBase {
  values?: number
  bits?: number
}

export interface ParamDocsFile {
  version: string
  vehicles: string[]
  choices: Choice[][]
  /** The vehicles are bits, by their order in the list. */
  params: Record<string, [vehicles: number, doc: StoredDoc][]>
}

export interface ParamDoc extends DocBase {
  values?: Choice[]
  bits?: Choice[]
}

export interface ParamDocs {
  version: string
  vehicle: string
  get: (name: string) => ParamDoc | undefined
}

/** Parameters with the same name can differ between vehicles, so the closest vehicle is found. */
export function docsFor(file: ParamDocsFile, names: Iterable<string>) {
  const { version, vehicles, choices, params } = file
  const known = [...names].filter((name) => Object.hasOwn(params, name))

  const counts = vehicles.map(
    (_, index) =>
      known.filter((name) => params[name].some(([mask]) => (mask & (1 << index)) !== 0)).length,
  )

  const index = counts.indexOf(Math.max(...counts))
  const cache = new Map<string, ParamDoc | undefined>()

  const find = (name: string): ParamDoc | undefined => {
    if (!Object.hasOwn(params, name)) {
      return undefined
    }

    const variants = params[name]
    const [, doc] = variants.find(([mask]) => (mask & (1 << index)) !== 0) ?? variants[0]

    return {
      ...doc,
      values: doc.values === undefined ? undefined : choices[doc.values],
      bits: doc.bits === undefined ? undefined : choices[doc.bits],
    }
  }

  const docs: ParamDocs = {
    version,
    vehicle: vehicles[index],
    get: (name) => {
      if (!cache.has(name)) {
        cache.set(name, find(name))
      }

      return cache.get(name)
    },
  }

  return docs
}
