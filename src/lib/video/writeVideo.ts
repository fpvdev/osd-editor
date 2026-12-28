import { joinBytes, letters, u16, u32, u64, u8, writeBox, writeFullBox } from './boxes'

/** Where the bytes of a new file go. */
export interface Output {
  write: (data: Uint8Array) => Promise<void>
  /** Replaces bytes that were written before. */
  replace: (position: number, data: Uint8Array) => Promise<void>
}

interface WrittenSample {
  offset: number
  size: number
  /** Ticks. */
  time: number
  isKey: boolean
  /** Uncompressed sound is written in blocks of many samples, and each of them lasts one tick. */
  count: number
}

interface VideoFormat {
  width: number
  height: number
  timescale: number
  /** The name of the samples. ProRes 4444 is written to a MOV file and has a transparent background. */
  sample: 'avc1' | 'hvc1' | 'ap4h'
  /** The box with the settings of the codec, if it has them. */
  settings?: 'avcC' | 'hvcC'
}

interface AudioFormat {
  timescale: number
  description: Uint8Array
}

const MOVIE_TIMESCALE = 1000
const MATRIX = u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)
const LANGUAGE = 0x55c4
const DATA_HEADER = 16
const RESOLUTION = u32(72 * 0x10000, 72 * 0x10000)
const BT709 = u16(1, 1, 1)
/** Bits of a pixel, with and without the transparency. */
const DEPTH = { opaque: 24, transparent: 32 }

type Row = [count: number, value: number]

/** Joins equal numbers that go in a row. */
function pack(values: Row[]) {
  const rows: Row[] = []

  for (const [count, value] of values) {
    const last = rows.at(-1)

    if (last?.[1] === value) {
      last[0] += count
    } else {
      rows.push([count, value])
    }
  }

  return rows
}

const writeTable = (name: string, rows: number[][], version = 0) =>
  writeFullBox(
    name,
    { version },
    u32(rows.length),
    rows.flatMap((row) => u32(...row)),
  )

/** Writes when the samples are decoded and shown. They are given in the order of decoding. */
function writeTimes(samples: WrittenSample[], end: number) {
  const decoded = samples.map(({ time }) => time).toSorted((a, b) => a - b)

  const durations = samples.flatMap(({ count }, i): Row[] => {
    const duration = (decoded[i + 1] ?? end) - decoded[i]

    return count === 1
      ? [[1, duration]]
      : [
          [count - 1, 1],
          [1, Math.max(0, duration - count + 1)],
        ]
  })

  const delays = samples.map(({ time }, i) => time - decoded[i])

  return [
    writeTable('stts', pack(durations)),
    ...(delays.some((delay) => delay !== 0)
      ? [writeTable('ctts', pack(delays.map((delay) => [1, delay])), 1)]
      : []),
  ]
}

/** Every chunk has one block. A row is only needed for a block of another length. */
const writeCounts = (samples: WrittenSample[]) =>
  samples.flatMap(({ count }, i) => (count === samples[i - 1]?.count ? [] : [[i + 1, count, 1]]))

function writeSizes(samples: WrittenSample[]) {
  const total = samples.reduce((sum, { count }) => sum + count, 0)

  // Samples that are in blocks have one size.
  return total > samples.length
    ? writeFullBox('stsz', {}, u32(samples[0].size / samples[0].count, total))
    : writeFullBox(
        'stsz',
        {},
        u32(0, total),
        samples.flatMap(({ size }) => u32(size)),
      )
}

function writeSampleTable(samples: WrittenSample[], description: Uint8Array, end: number) {
  const keys = samples.flatMap(({ isKey }, i) => (isKey ? [[i + 1]] : []))

  return writeBox(
    'stbl',
    description,
    ...writeTimes(samples, end),
    ...(keys.length < samples.length ? [writeTable('stss', keys)] : []),
    writeTable('stsc', writeCounts(samples)),
    writeSizes(samples),
    writeFullBox(
      'co64',
      {},
      u32(samples.length),
      samples.flatMap(({ offset }) => u64(offset)),
    ),
  )
}

interface TrackOptions {
  id: number
  samples: WrittenSample[]
  timescale: number
  /** Ticks when the last sample ends. */
  end: number
  kind: 'vide' | 'soun'
  width: number
  height: number
  description: Uint8Array
  header: Uint8Array
}

function writeTrack(options: TrackOptions) {
  const { id, samples, timescale, end, kind, width, height, description, header } = options
  const duration = Math.round((end / timescale) * MOVIE_TIMESCALE)

  return writeBox(
    'trak',
    writeFullBox(
      'tkhd',
      { flags: 3 },
      u32(0, 0, id, 0, duration, 0, 0),
      u16(0, 0, kind === 'soun' ? 0x100 : 0, 0),
      MATRIX,
      u32(width * 0x10000, height * 0x10000),
    ),
    writeBox(
      'mdia',
      writeFullBox(
        'mdhd',
        { version: 1 },
        u64(0),
        u64(0),
        u32(timescale),
        u64(end),
        u16(LANGUAGE, 0),
      ),
      writeFullBox('hdlr', {}, u32(0), letters(kind), u32(0, 0, 0), u8(0)),
      writeBox(
        'minf',
        header,
        writeBox('dinf', writeFullBox('dref', {}, u32(1), writeFullBox('url ', { flags: 1 }))),
        writeSampleTable(samples, description, end),
      ),
    ),
  )
}

function writeVideoDescription(format: VideoFormat, settings: Uint8Array | null) {
  const { sample, width, height } = format
  const isMov = sample === 'ap4h'

  return writeFullBox(
    'stsd',
    {},
    u32(1),
    writeBox(
      sample,
      u32(0),
      u16(0, 1),
      u32(0, 0, 0, 0),
      u16(width, height),
      RESOLUTION,
      u32(0),
      u16(1),
      new Uint8Array(32),
      u16(isMov ? DEPTH.transparent : DEPTH.opaque, 0xffff),
      format.settings && settings ? writeBox(format.settings, settings) : [],
      writeBox('colr', isMov ? [...letters('nclc'), ...BT709] : [...letters('nclx'), ...BT709, 0]),
    ),
  )
}

const MP4_BRANDS = ['isom', 'iso2', 'mp41']

/** Writes an MP4 or a MOV file. The samples go to the output at once, and the tables come after them. */
export class VideoWriter {
  private readonly output: Output
  private readonly video: VideoFormat
  private readonly audio: AudioFormat | null
  private readonly videoSamples: WrittenSample[] = []
  private readonly audioSamples: WrittenSample[] = []
  private settings: Uint8Array | null = null
  private position = 0
  private dataStart = 0

  constructor(output: Output, video: VideoFormat, audio: AudioFormat | null) {
    this.output = output
    this.video = video
    this.audio = audio
  }

  private async write(data: Uint8Array) {
    this.position += data.length
    await this.output.write(data)
  }

  /** The size of the data is not known yet. */
  async start() {
    const { sample } = this.video
    const brands = sample === 'ap4h' ? ['qt  '] : [...MP4_BRANDS, sample]

    await this.write(writeBox('ftyp', letters(brands[0]), u32(512), letters(brands.join(''))))

    this.dataStart = this.position
    await this.write(joinBytes([u32(1), letters('mdat'), u64(DATA_HEADER)]))
  }

  /** The encoder tells its settings with the first frame. */
  setVideoSettings(settings: Uint8Array) {
    this.settings = settings
  }

  /** Times are in seconds. */
  async addVideo(data: Uint8Array, time: number, isKey: boolean) {
    this.videoSamples.push(this.describe(data, time * this.video.timescale, isKey))
    await this.write(data)
  }

  /** Shows the previous frame again without a copy of it. */
  repeatVideo(time: number) {
    const previous = this.videoSamples.at(-1)!

    this.videoSamples.push({ ...previous, time: Math.round(time * this.video.timescale) })
  }

  async addAudio(data: Uint8Array, time: number, count: number) {
    const block = this.describe(data, time * this.audio!.timescale, true)

    this.audioSamples.push({ ...block, count })
    await this.write(data)
  }

  private describe({ length }: Uint8Array, time: number, isKey: boolean): WrittenSample {
    return {
      offset: this.position,
      size: length,
      time: Math.max(0, Math.round(time)),
      isKey,
      count: 1,
    }
  }

  /** The tables tell the length of the last frame by the end of the video. */
  async finish(duration: number) {
    const { video, audio, settings } = this
    const dataSize = this.position - this.dataStart

    const tracks = [
      writeTrack({
        id: 1,
        samples: this.videoSamples,
        timescale: video.timescale,
        end: Math.round(duration * video.timescale),
        kind: 'vide',
        width: video.width,
        height: video.height,
        description: writeVideoDescription(video, settings),
        header: writeFullBox('vmhd', { flags: 1 }, u16(0, 0, 0, 0)),
      }),
    ]

    const lastSound = this.audioSamples.at(-1)

    if (audio && lastSound) {
      tracks.push(
        writeTrack({
          id: 2,
          samples: this.audioSamples,
          timescale: audio.timescale,
          end: Math.max(Math.round(duration * audio.timescale), lastSound.time + lastSound.count),
          kind: 'soun',
          width: 0,
          height: 0,
          description: writeBox('stsd', audio.description),
          header: writeFullBox('smhd', {}, u32(0)),
        }),
      )
    }

    await this.write(
      writeBox(
        'moov',
        writeFullBox(
          'mvhd',
          {},
          u32(0, 0, MOVIE_TIMESCALE, Math.round(duration * MOVIE_TIMESCALE), 0x10000),
          u16(0x100, 0),
          u32(0, 0),
          MATRIX,
          u32(0, 0, 0, 0, 0, 0, tracks.length + 1),
        ),
        ...tracks,
      ),
    )

    await this.output.replace(this.dataStart + 8, new Uint8Array(u64(dataSize)))
  }
}
