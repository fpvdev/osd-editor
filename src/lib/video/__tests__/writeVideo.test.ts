import { describe, expect, it } from 'vitest'

import { letters } from '../boxes'
import { joinClips } from '../clips'
import { readData, readVideo, type Video } from '../readVideo'
import { VideoWriter } from '../writeVideo'

const RATE = 50
const AVC_SETTINGS = new Uint8Array([1, 0x64, 0, 0x28, 0xff, 0xe0, 0])

function createFile() {
  let bytes: number[] = []

  return {
    output: {
      write: async (data: Uint8Array) => {
        bytes = [...bytes, ...data]
      },
      replace: async (position: number, data: Uint8Array) => {
        bytes.splice(position, data.length, ...data)
      },
    },
    file: () => new File([new Uint8Array(bytes)], 'flight.mp4'),
  }
}

describe('VideoWriter', () => {
  it('writes frames that are read back', async () => {
    const { output, file } = createFile()

    const writer = new VideoWriter(
      output,
      { width: 1920, height: 1080, timescale: 1000, sample: 'avc1', settings: 'avcC' },
      null,
    )

    // In the order of decoding.
    const times = [0, 2, 1, 3]

    await writer.start()
    writer.setVideoSettings(AVC_SETTINGS)

    for (const [i, time] of times.entries()) {
      await writer.addVideo(new Uint8Array([i, i, i]), time / RATE, i === 0)
    }

    await writer.finish(4 / RATE)

    const { video, audio, duration } = await readVideo(file())
    const frames: number[][] = []

    for await (const { data } of readData(file(), video.samples)) {
      frames.push([...data])
    }

    expect(video).toMatchObject({ width: 1920, height: 1080, codec: 'avc1.640028' })
    expect(video.description).toEqual(AVC_SETTINGS)
    expect(video.samples.map(({ time }) => time)).toEqual([0, 40, 20, 60])
    expect(video.samples.map(({ isKey }) => isKey)).toEqual([true, false, false, false])
    expect(frames.map(([first]) => first)).toEqual([0, 1, 2, 3])
    expect(duration).toBeCloseTo(4 / RATE)
    expect(audio).toBeNull()
  })

  it('keeps uncompressed sound in blocks', async () => {
    const { output, file } = createFile()
    // A box with nothing but its name, as the sound is copied without a look at it.
    const description = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 8, ...letters('sowt')])

    const writer = new VideoWriter(
      output,
      { width: 1920, height: 1080, timescale: 1000, sample: 'avc1', settings: 'avcC' },
      { timescale: 100, description },
    )

    await writer.start()
    writer.setVideoSettings(AVC_SETTINGS)
    await writer.addVideo(new Uint8Array([1]), 0, true)
    await writer.addAudio(new Uint8Array(12), 0, 3)
    await writer.addAudio(new Uint8Array(8), 0.03, 2)
    await writer.finish(0.05)

    const { audio } = await readVideo(file())

    expect(audio?.samples).toMatchObject([
      { size: 12, time: 0, count: 3 },
      { size: 8, time: 3, count: 2 },
    ])
  })
})

describe('joinClips', () => {
  const clip = (name: string, createdAt: number, duration: number, frame = 1001) =>
    ({
      file: { name },
      createdAt,
      duration,
      video: { timescale: 60_000, samples: [{ duration: frame }] },
    }) as Video

  it('puts the parts of a recording one after another', () => {
    const clips = joinClips([clip('b', 1287, 286.1), clip('c', 1700, 60), clip('a', 1000, 286.15)])

    expect(clips.map(({ video }) => video.file.name)).toEqual(['a', 'b', 'c'])
    expect(clips.map(({ start }) => start)).toEqual([0, 286.15, 286.15 + 413])
  })

  it('knows cameras that take 60 frames in a second and write 59.94', () => {
    const rates = joinClips([clip('a', 0, 60), clip('b', 60, 60, 1000)]).map(({ rate }) => rate)

    expect(rates).toEqual([1 / 1.001, 1])
  })
})
