import { bytesOf, findBox, part, readBoxes, readOuterBox, VideoError } from './boxes'
import { CODECS } from './codecs'

/** Seconds from 1904, where MP4 files count from, to 1970. */
const EPOCH = 2082844800
const SAMPLE_ENTRY = 78
/** How many samples of uncompressed sound are kept together. */
const BLOCK = 1024
/** The track where DJI writes the data of the camera. */
const CAMERA_DATA = 'djmd'

export interface Sample {
  offset: number
  size: number
  /** Ticks when it is shown. */
  time: number
  duration: number
  isKey: boolean
}

export interface Track {
  /** Ticks in a second. */
  timescale: number
  samples: Sample[]
}

export interface VideoTrack extends Track {
  codec: string
  /** The settings that the decoder needs. */
  description: Uint8Array
  width: number
  height: number
}

export interface SoundSample extends Sample {
  /** Uncompressed sound has a sample for every tick, so many of them are kept together. */
  count: number
}

export interface AudioTrack extends Track {
  samples: SoundSample[]
  /** The box that describes the samples, to copy them as they are. */
  description: Uint8Array
}

export interface Video {
  file: File
  video: VideoTrack
  audio: AudioTrack | null
  /** Has a packet for every frame. */
  cameraData: Track | null
  /** Seconds. */
  duration: number
  /** Seconds since 1970 by the clock of the camera, or null when it was not set. */
  createdAt: number | null
}

/** Reads a table of numbers after the version, the flags and the count. */
function readTable(view: DataView | null, columns: number, start = 8) {
  if (!view) {
    return []
  }

  const count = view.getUint32(start - 4)

  return Array.from({ length: count }, (_, row) =>
    Array.from({ length: columns }, (_, column) =>
      view.getUint32(start + (row * columns + column) * 4),
    ),
  )
}

function readSizes(view: DataView | null) {
  if (!view) {
    return []
  }

  const same = view.getUint32(4)

  return same > 0
    ? new Array<number>(view.getUint32(8)).fill(same)
    : readTable(view, 1, 12).map(([size]) => size)
}

function readChunkOffsets(table: DataView) {
  const long = findBox(table, 'co64')

  if (!long) {
    return readTable(findBox(table, 'stco'), 1).map(([offset]) => offset)
  }

  return Array.from({ length: long.getUint32(4) }, (_, i) => Number(long.getBigUint64(8 + i * 8)))
}

/** Samples are in chunks, and only the chunks have an address. */
function readChunks(table: DataView) {
  const groups = readTable(findBox(table, 'stsc'), 3)
  let group = 0

  return readChunkOffsets(table).map((offset, i) => {
    if (groups[group + 1]?.[0] === i + 1) {
      group++
    }

    return { offset, count: groups[group][1] }
  })
}

function readOffsets(table: DataView, sizes: number[]) {
  const offsets: number[] = []

  for (const chunk of readChunks(table)) {
    let { offset } = chunk

    for (let left = chunk.count; left > 0 && offsets.length < sizes.length; left--) {
      offsets.push(offset)
      offset += sizes[offsets.length - 1]
    }
  }

  return offsets
}

/** The place in the track where the video begins. */
function readStart(track: DataView) {
  const edits = findBox(track, 'edts', 'elst')

  if (!edits) {
    return 0
  }

  const isLong = edits.getUint8(0) === 1
  const length = isLong ? 20 : 12

  for (let i = 0; i < edits.getUint32(4); i++) {
    const at = 8 + i * length

    const start = isLong ? Number(edits.getBigInt64(at + 8)) : edits.getInt32(at + 4)

    if (start >= 0) {
      return start
    }
  }

  return 0
}

function readSamples(track: DataView, table: DataView): Sample[] {
  const sizes = readSizes(findBox(table, 'stsz'))
  const offsets = readOffsets(table, sizes)
  const durations = readTable(findBox(table, 'stts'), 2)
  const delays = readTable(findBox(table, 'ctts'), 2)
  const keys = findBox(table, 'stss')
  const keyNumbers = new Set(readTable(keys, 1).map(([number]) => number))

  const spread = (rows: number[][]) =>
    rows.flatMap(([count, value]) => new Array<number>(count).fill(value))

  const allDurations = spread(durations)
  const allDelays = spread(delays)
  let time = -readStart(track)

  return offsets.map((offset, i) => {
    const duration = allDurations[i] ?? 0
    const sample = {
      offset,
      size: sizes[i],
      // Delays can be negative.
      time: time + ((allDelays[i] ?? 0) | 0),
      duration,
      isKey: !keys || keyNumbers.has(i + 1),
    }

    time += duration

    return sample
  })
}

/** Reads uncompressed sound. Its samples have one size and last one tick. */
function readBlocks(track: DataView, table: DataView, size: number): SoundSample[] {
  const blocks: SoundSample[] = []
  let time = 0 - readStart(track)

  for (const chunk of readChunks(table)) {
    for (let first = 0; first < chunk.count; first += BLOCK) {
      const count = Math.min(BLOCK, chunk.count - first)

      blocks.push({
        offset: chunk.offset + first * size,
        size: count * size,
        time,
        duration: count,
        isKey: true,
        count,
      })

      time += count
    }
  }

  return blocks
}

function readSound(track: DataView, table: DataView): SoundSample[] {
  const size = findBox(table, 'stsz')?.getUint32(4) ?? 0
  const durations = readTable(findBox(table, 'stts'), 2)
  const isUncompressed = size > 0 && durations.every(([, duration]) => duration === 1)

  return isUncompressed
    ? readBlocks(track, table, size)
    : readSamples(track, table).map((sample) => ({ ...sample, count: 1 }))
}

const readTimescale = (media: DataView) => {
  const header = findBox(media, 'mdhd')!

  return header.getUint32(header.getUint8(0) === 1 ? 20 : 12)
}

function readTrack(track: DataView) {
  const media = findBox(track, 'mdia')
  const handler = media && findBox(media, 'hdlr')
  const table = media && findBox(media, 'minf', 'stbl')
  const description = table && findBox(table, 'stsd')

  if (!handler || !description) {
    return null
  }

  return {
    kind: String.fromCharCode(...bytesOf(part(handler, 8, 4))),
    description,
    read: (): Track => ({ timescale: readTimescale(media), samples: readSamples(track, table) }),
    readAudio: (): AudioTrack => ({
      timescale: readTimescale(media),
      samples: readSound(track, table),
      description: bytesOf(description),
    }),
  }
}

type FoundTrack = NonNullable<ReturnType<typeof readTrack>>

function readVideoTrack({ description, read }: FoundTrack): VideoTrack {
  const [entry] = readBoxes(description, 8)
  const codec = entry && CODECS[entry.name]
  const settings =
    codec && readBoxes(entry.view, SAMPLE_ENTRY).find(({ name }) => name === codec.settings)

  if (!settings) {
    throw new VideoError('This video is not H.264 or H.265.')
  }

  return {
    ...read(),
    codec: codec.codecOf(entry.name, settings.view),
    description: bytesOf(settings.view),
    width: entry.view.getUint16(24),
    height: entry.view.getUint16(26),
  }
}

/** Reads where the frames are, but not the frames, as videos are too large for it. */
export async function readVideo(file: File): Promise<Video> {
  const movie = await readOuterBox(file, 'moov')

  if (!movie) {
    throw new VideoError(`${file.name} is damaged or is not an MP4 or MOV video.`)
  }

  const tracks = readBoxes(movie)
    .filter(({ name }) => name === 'trak')
    .map(({ view }) => readTrack(view))
    .filter((track) => track !== null)

  const found = tracks.find(({ kind }) => kind === 'vide')

  if (!found) {
    throw new VideoError(`There is no video in ${file.name}.`)
  }

  const video = readVideoTrack(found)
  const audio = tracks.find(({ kind }) => kind === 'soun')?.readAudio()
  const cameraData = tracks.find(
    ({ description }) => readBoxes(description, 8)[0]?.name === CAMERA_DATA,
  )

  const end = video.samples.reduce((last, { time, duration }) => Math.max(last, time + duration), 0)

  if (end === 0) {
    throw new VideoError(`There are no frames in ${file.name}.`)
  }

  const header = findBox(movie, 'mvhd')!

  const created = header.getUint8(0) === 1 ? Number(header.getBigUint64(4)) : header.getUint32(4)

  return {
    file,
    video,
    audio: audio && audio.samples.length > 0 ? audio : null,
    cameraData: cameraData?.read() ?? null,
    duration: end / video.timescale,
    createdAt: created > EPOCH ? created - EPOCH : null,
  }
}

const MAX_READ = 16 * 1024 * 1024

/** Reads samples in the order of the file. Close ones are read together. */
export async function* readData<T extends Sample>(file: Blob, samples: T[], maxRead = MAX_READ) {
  let i = 0

  while (i < samples.length) {
    const start = samples[i].offset
    let end = start + samples[i].size
    let next = i + 1

    while (next < samples.length) {
      const { offset, size } = samples[next]

      if (offset < end || offset + size - start > maxRead) {
        break
      }

      end = offset + size
      next++
    }

    const data = new Uint8Array(await file.slice(start, end).arrayBuffer())

    for (const sample of samples.slice(i, next)) {
      const at = sample.offset - start

      yield { sample, data: data.subarray(at, at + sample.size) }
    }

    i = next
  }
}
