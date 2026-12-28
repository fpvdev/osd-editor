/** The binary logs that ArduPilot writes to its flash or SD card. */

const HEADER = [0xa3, 0x95]
const HEADER_LENGTH = 3
const FORMAT_TYPE = 128
const FORMAT_LENGTH = 89
const TIME = 'TimeUS'
const MICROSECONDS = 1e6

/** Seconds that a log can be silent. A later time comes from damaged bytes. */
const LONGEST_PAUSE = 600

type Read = (view: DataView, at: number) => number

interface Field {
  size: number
  read?: Read
  isText?: boolean
}

const readHalf: Read = (view, at) => {
  const bits = view.getUint16(at, true)
  const exponent = (bits >> 10) & 0x1f
  const fraction = bits & 0x3ff
  const sign = bits >> 15 ? -1 : 1

  if (exponent === 0x1f) {
    return fraction ? NaN : sign * Infinity
  }

  return exponent === 0
    ? sign * fraction * 2 ** -24
    : sign * (1 + fraction / 1024) * 2 ** (exponent - 15)
}

const FIELDS: Record<string, Field> = {
  a: { size: 64 },
  b: { size: 1, read: (view, at) => view.getInt8(at) },
  B: { size: 1, read: (view, at) => view.getUint8(at) },
  M: { size: 1, read: (view, at) => view.getUint8(at) },
  h: { size: 2, read: (view, at) => view.getInt16(at, true) },
  H: { size: 2, read: (view, at) => view.getUint16(at, true) },
  i: { size: 4, read: (view, at) => view.getInt32(at, true) },
  I: { size: 4, read: (view, at) => view.getUint32(at, true) },
  L: { size: 4, read: (view, at) => view.getInt32(at, true) },
  q: { size: 8, read: (view, at) => Number(view.getBigInt64(at, true)) },
  Q: { size: 8, read: (view, at) => Number(view.getBigUint64(at, true)) },
  g: { size: 2, read: readHalf },
  f: { size: 4, read: (view, at) => view.getFloat32(at, true) },
  d: { size: 8, read: (view, at) => view.getFloat64(at, true) },
  c: { size: 2, read: (view, at) => view.getInt16(at, true) / 100 },
  C: { size: 2, read: (view, at) => view.getUint16(at, true) / 100 },
  e: { size: 4, read: (view, at) => view.getInt32(at, true) / 100 },
  E: { size: 4, read: (view, at) => view.getUint32(at, true) / 100 },
  n: { size: 4, isText: true },
  N: { size: 16, isText: true },
  Z: { size: 64, isText: true },
}

/** The records of one type. A column has a value for each of them. */
export interface LogTable {
  /** Seconds since the flight controller started. */
  times: number[]
  numbers: Record<string, number[]>
  texts: Record<string, string[]>
}

export type LogTables = Map<string, LogTable>

interface RecordType {
  length: number
  table: LogTable | null
  timeAt: number
  numbers: { read: Read; at: number; column: number[] }[]
  texts: { size: number; at: number; column: string[] }[]
}

function readText(view: DataView, at: number, size: number) {
  const bytes = new Uint8Array(view.buffer, view.byteOffset + at, size)
  const end = bytes.indexOf(0)

  return String.fromCharCode(...(end < 0 ? bytes : bytes.subarray(0, end)))
}

/** Reads which columns the records have, and where. */
function readFormat(view: DataView, at: number, isWanted: (name: string) => boolean) {
  const type = view.getUint8(at + 3)
  const length = view.getUint8(at + 4)
  const name = readText(view, at + 5, 4)
  const codes = readText(view, at + 9, 16)
  const labels = readText(view, at + 25, 64).split(',')
  const record: RecordType = { length, table: null, timeAt: -1, numbers: [], texts: [] }

  if (!isWanted(name)) {
    return { type, name, record }
  }

  const table: LogTable = { times: [], numbers: {}, texts: {} }
  let offset = HEADER_LENGTH

  for (const [i, code] of [...codes].entries()) {
    const field = FIELDS[code]
    const label = labels[i]

    if (!field) {
      break
    }

    if (label === TIME) {
      record.timeAt = offset
    } else if (field.isText) {
      table.texts[label] = []
      record.texts.push({ size: field.size, at: offset, column: table.texts[label] })
    } else if (field.read) {
      table.numbers[label] = []
      record.numbers.push({ read: field.read, at: offset, column: table.numbers[label] })
    }

    offset += field.size
  }

  record.table = record.timeAt < 0 || offset > length ? null : table

  return { type, name, record }
}

/** Reads the wanted messages and skips damaged bytes. */
export function readTables(buffer: ArrayBuffer, wanted: readonly string[]): LogTables {
  const view = new DataView(buffer)
  const types = new Map<number, RecordType>()
  const tables: LogTables = new Map()
  let latest: number | null = null
  let at = 0

  const readRecord = ({ table, timeAt, numbers, texts }: RecordType) => {
    if (!table) {
      return
    }

    const time = FIELDS.Q.read!(view, at + timeAt) / MICROSECONDS

    if (time < (table.times.at(-1) ?? 0) || (latest !== null && time > latest + LONGEST_PAUSE)) {
      return
    }

    latest = Math.max(latest ?? 0, time)
    table.times.push(time)

    for (const { read, at: offset, column } of numbers) {
      column.push(read(view, at + offset))
    }

    for (const { size, at: offset, column } of texts) {
      column.push(readText(view, at + offset, size))
    }
  }

  while (at + HEADER_LENGTH <= view.byteLength) {
    if (view.getUint8(at) !== HEADER[0] || view.getUint8(at + 1) !== HEADER[1]) {
      at++
      continue
    }

    const id = view.getUint8(at + 2)
    const length = id === FORMAT_TYPE ? FORMAT_LENGTH : types.get(id)?.length

    if (!length) {
      at++
      continue
    }

    if (at + length > view.byteLength) {
      break
    }

    if (id === FORMAT_TYPE) {
      const { type, name, record } = readFormat(view, at, (found) => wanted.includes(found))

      if (!types.has(type)) {
        types.set(type, record)

        if (record.table) {
          tables.set(name, record.table)
        }
      }
    } else {
      readRecord(types.get(id)!)
    }

    at += length
  }

  return tables
}
