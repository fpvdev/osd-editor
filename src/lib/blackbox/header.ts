import { ENCODING, GROUP_SIZES } from './stream'

const START = 'H Product:Blackbox'
const LINE_START = 'H '
const NEW_LINE = 10

export type FrameType = 'I' | 'P' | 'G' | 'H' | 'S'

export interface Field {
  name: string
  isSigned: boolean
  predictor: number
}

/** The fields of one kind of frames. */
export interface FrameFormat {
  fields: Field[]
  /** Fields that are packed together. */
  groups: { encoding: number; from: number; count: number }[]
}

export interface Header {
  /** The settings of the flight controller by their names. */
  settings: Map<string, string>
  formats: Partial<Record<FrameType, FrameFormat>>
  /** Where the frames begin. */
  end: number
}

const START_BYTES = new TextEncoder().encode(START)

/** Every flight in a log begins with its own header. */
export function findHeaders(bytes: Uint8Array) {
  const found: number[] = []

  for (
    let at = bytes.indexOf(START_BYTES[0]);
    at >= 0;
    at = bytes.indexOf(START_BYTES[0], at + 1)
  ) {
    if (START_BYTES.every((byte, i) => bytes[at + i] === byte)) {
      found.push(at)
    }
  }

  return found
}

const toNumbers = (text = '') => text.split(',').map(Number)

/** Finds the fields in a row that have the same encoding and are packed together. */
function groupFields(encodings: number[]) {
  const groups: FrameFormat['groups'] = []

  for (const [i, encoding] of encodings.entries()) {
    const last = groups.at(-1)

    if (last?.encoding === encoding && last.count < (GROUP_SIZES[encoding] ?? 1)) {
      last.count++
    } else {
      groups.push({ encoding, from: i, count: 1 })
    }
  }

  return groups
}

function readFormat(settings: Map<string, string>, type: FrameType): FrameFormat | undefined {
  // Frames with changes have the same fields as the whole ones.
  const names = settings.get(`Field ${type === 'P' ? 'I' : type} name`)?.split(',')
  const signs = toNumbers(settings.get(`Field ${type === 'P' ? 'I' : type} signed`))
  const predictors = toNumbers(settings.get(`Field ${type} predictor`))
  const encodings = toNumbers(settings.get(`Field ${type} encoding`))

  if (!names || encodings.length !== names.length) {
    return undefined
  }

  return {
    fields: names.map((name, i) => ({
      name,
      isSigned: signs[i] === 1,
      predictor: predictors[i] ?? 0,
    })),
    groups: groupFields(encodings).filter(({ encoding }) => encoding !== ENCODING.none),
  }
}

export function readHeader(bytes: Uint8Array, start: number): Header {
  const settings = new Map<string, string>()
  let at = start

  while (bytes[at] === LINE_START.charCodeAt(0) && bytes[at + 1] === LINE_START.charCodeAt(1)) {
    const end = bytes.indexOf(NEW_LINE, at)

    if (end < 0) {
      break
    }

    const line = String.fromCharCode(...bytes.subarray(at + LINE_START.length, end))
    const colon = line.indexOf(':')

    settings.set(line.slice(0, colon), line.slice(colon + 1).trim())
    at = end + 1
  }

  const format = (type: FrameType) => readFormat(settings, type)

  return {
    settings,
    formats: { I: format('I'), P: format('P'), G: format('G'), H: format('H'), S: format('S') },
    end: at,
  }
}
