import type { Field, FrameFormat, FrameType, Header } from './header'
import { createStream, type Stream } from './stream'

const FRAME_TYPES = 'IPGHSE'
const EVENT = { adjustment: 13, resume: 14, modes: 30, end: 255 }
/** Adjustments of fractional values have this bit in their number. */
const FLOAT_ADJUSTMENT = 128
const END_TEXT = 'End of log'

/** Microseconds without records. A later time can come from damaged bytes. */
const LONGEST_PAUSE = 10e6
/** The later time is right when so many whole frames with it follow each other closely. */
const AGREEING_FRAMES = 3
const CLOSE = 1e6
const CLOCK_RANGE = 2 ** 32

const PREDICTOR = {
  previous: 1,
  line: 2,
  average: 3,
  minThrottle: 4,
  firstMotor: 5,
  next: 6,
  home: 7,
  middle: 8,
  battery: 9,
  time: 10,
  minMotor: 11,
}

interface Known {
  minThrottle: number
  minMotor: number
  battery: number
  firstMotor: number
  home: number[]
  time: number
}

/** Turns what is written into the value of a field. */
function predict(field: Field, i: number, values: number[], known: Known, last: number[][]) {
  const [previous, beforePrevious] = last

  switch (field.predictor) {
    case PREDICTOR.previous:
      return previous[i]
    case PREDICTOR.line:
      return 2 * previous[i] - beforePrevious[i]
    case PREDICTOR.average:
      return Math.trunc((previous[i] + beforePrevious[i]) / 2)
    case PREDICTOR.minThrottle:
      return known.minThrottle
    case PREDICTOR.firstMotor:
      return values[known.firstMotor]
    case PREDICTOR.next:
      return previous[i] + 1
    case PREDICTOR.home:
      return known.home[Number(field.name.endsWith('[1]'))]
    case PREDICTOR.middle:
      return 1500
    case PREDICTOR.battery:
      return known.battery
    case PREDICTOR.time:
      return known.time
    case PREDICTOR.minMotor:
      return known.minMotor
    default:
      return 0
  }
}

function readFields(stream: Stream, format: FrameFormat, known: Known, last: number[][]) {
  const values = new Array<number>(format.fields.length).fill(0)

  for (const { encoding, from, count } of format.groups) {
    const group = stream.readGroup(encoding, count)

    for (let k = 0; k < count; k++) {
      values[from + k] = group[k]
    }
  }

  for (let i = 0; i < values.length; i++) {
    const field = format.fields[i]
    const value = values[i] + predict(field, i, values, known, last)

    values[i] = field.isSigned ? value | 0 : value >>> 0
  }

  return values
}

/** Returns the time of the clock when the log goes on after a pause, or null. */
function readEvent(stream: Stream) {
  switch (stream.readByte()) {
    case EVENT.modes:
      stream.readUnsigned()
      stream.readUnsigned()
      break
    case EVENT.adjustment:
      if (stream.readByte() & FLOAT_ADJUSTMENT) {
        stream.moveTo(stream.position() + 4)
      } else {
        stream.readSigned()
      }

      break
    case EVENT.resume:
      stream.readUnsigned()

      return stream.readUnsigned()
    default:
      stream.readUnsigned()
  }

  return null
}

export interface FrameHandlers {
  /** The times are in microseconds and go on when the clock of the flight controller overflows. */
  onMain: (time: number, values: number[]) => void
  onGps: (time: number, values: number[]) => void
  /** It has no time before the first main frame. */
  onSlow: (time: number | null, values: number[]) => void
  onHome: (time: number | null, values: number[]) => void
}

/** Reads the frames of one flight and skips damaged ones. */
export function readFrames(
  bytes: Uint8Array,
  header: Header,
  end: number,
  handlers: FrameHandlers,
) {
  const { settings, formats } = header
  const stream = createStream(bytes, end)
  const setting = (name: string) => Number(settings.get(name)?.split(',')[0] ?? 0)
  const mainFields = formats.I?.fields.map(({ name }) => name) ?? []
  const timeField = mainFields.indexOf('time')
  const gpsTimeField = formats.G?.fields.findIndex(({ name }) => name === 'time') ?? -1

  const known: Known = {
    minThrottle: setting('minthrottle'),
    minMotor: setting('motorOutput'),
    battery: setting('vbatref'),
    firstMotor: mainFields.indexOf('motor[0]'),
    home: [0, 0],
    time: 0,
  }

  /** The last two main frames. After a damaged one they are unknown until the next whole frame. */
  let last: number[][] | null = null
  let time: number | null = null
  let late = { clock: 0, count: 0 }

  const isEnd = (position: number) =>
    bytes[position] === EVENT.end &&
    [...END_TEXT].every((letter, i) => bytes[position + 1 + i] === letter.charCodeAt(0))

  /** A frame is damaged when no other one follows it. */
  const isWhole = () =>
    !stream.isOver() &&
    (stream.position() === end ||
      FRAME_TYPES.includes(String.fromCharCode(bytes[stream.position()])))

  const passedBetween = (from: number, to: number) => (to - from + CLOCK_RANGE) % CLOCK_RANGE
  const passedSince = (clock: number) => passedBetween(known.time, clock)

  /** Tells whether a time is too late to be true. After a long pause it is believed a bit later. */
  const isDoubtful = (clock: number) => {
    const passed = passedSince(clock)

    if (time === null || passed <= LONGEST_PAUSE) {
      late.count = 0

      return false
    }

    // More than half of the range is a step back.
    const isNext = passed < CLOCK_RANGE / 2 && passedBetween(late.clock, clock) < CLOSE

    late = { clock, count: isNext ? late.count + 1 : 1 }

    return late.count < AGREEING_FRAMES
  }

  const readMain = (type: 'I' | 'P', format: FrameFormat) => {
    const values = readFields(stream, format, known, last ?? [[], []])

    if (!isWhole()) {
      return false
    }

    if (type === 'P' && !last) {
      return true
    }

    const clock = values[timeField]

    if (isDoubtful(clock)) {
      last = null

      return true
    }

    time = time === null ? clock : time + passedSince(clock)
    known.time = clock
    last = [values, type === 'P' && last ? last[0] : values]
    handlers.onMain(time, values)

    return true
  }

  const readOther = (type: 'G' | 'H' | 'S', format: FrameFormat) => {
    const values = readFields(stream, format, known, [[], []])

    if (!isWhole()) {
      return false
    }

    if (type === 'S') {
      handlers.onSlow(time, values)
    } else if (type === 'H') {
      known.home = values
      handlers.onHome(time, values)
    } else if (time !== null) {
      const sinceMain = gpsTimeField < 0 ? 0 : (values[gpsTimeField] - known.time) | 0

      handlers.onGps(time + sinceMain, values)
    }

    return true
  }

  const readPause = () => {
    const resumedAt = readEvent(stream)

    if (!isWhole()) {
      return false
    }

    if (resumedAt !== null && time !== null) {
      time += passedSince(resumedAt)
      known.time = resumedAt
    }

    return true
  }

  const readNext = (type: FrameType | 'E') => {
    if (type === 'E') {
      return readPause()
    }

    const format = formats[type]

    if (!format) {
      return false
    }

    return type === 'I' || type === 'P' ? readMain(type, format) : readOther(type, format)
  }

  stream.moveTo(header.end)

  while (stream.position() < end) {
    const start = stream.position()
    const type = String.fromCharCode(stream.readByte())

    if (type === 'E' && isEnd(start + 1)) {
      break
    }

    if (FRAME_TYPES.includes(type) && readNext(type as FrameType | 'E')) {
      continue
    }

    last = null
    stream.moveTo(start + 1)
  }
}
