import { describe, expect, it } from 'vitest'

import type { Clip } from '../clips'
import { alignPiece, cutClips, framesIn, momentsOf, placePieces, type Piece } from '../pieces'
import type { Video } from '../readVideo'

const FRAME = 1001
const TIMESCALE = 60_000

const createVideo = (frames: number) =>
  ({
    duration: (frames * FRAME) / TIMESCALE,
    video: {
      timescale: TIMESCALE,
      samples: Array.from({ length: frames }, (_, i) => ({ time: i * FRAME, duration: FRAME })),
    },
  }) as Video

describe('cutClips', () => {
  const clips = [10, 5, 20].map((duration) => ({ video: { duration } }) as Clip)
  const cut = (from: number, to: number) =>
    cutClips(clips, { from, to }).map((part) => [clips.indexOf(part.clip), part.from, part.to])

  it('finds the seconds of every part', () => {
    expect(cut(8, 18)).toEqual([
      [0, 8, 10],
      [1, 0, 5],
      [2, 0, 3],
    ])
  })

  it('skips parts that are outside', () => {
    expect(cut(10, 15)).toEqual([[1, 0, 5]])
  })
})

describe('alignPiece', () => {
  it('keeps the same frames and lasts as long as they do', () => {
    const video = createVideo(600)

    for (let from = 0; from < 8; from += 0.37) {
      const piece = { video, frameStep: 1, from, to: from + 1.5 } as Piece
      const aligned = alignPiece(piece)
      const frames = framesIn(video.video, piece)

      expect(framesIn(video.video, aligned)).toEqual(frames)
      expect(aligned.to - aligned.from).toBeCloseTo((frames.length * FRAME) / TIMESCALE)
    }
  })

  it('leaves out a frame that has no pair when every second one is saved', () => {
    const video = createVideo(11)
    const { from, to } = alignPiece({ video, frameStep: 2, from: 0, to: 1 } as Piece)

    expect(framesIn(video.video, { from, to })).toHaveLength(10)
  })
})

describe('momentsOf', () => {
  it('goes on evenly where two files meet', () => {
    const video = createVideo(100)
    const piece = { video, frameStep: 1, from: 0.5, to: video.duration } as Piece
    const { placed, duration } = placePieces([piece, piece])

    const written = placed.flatMap((item) =>
      momentsOf(item, 60).map((time) => item.start + time - item.from),
    )

    expect(written).toHaveLength(Math.ceil(duration * 60))
    written.forEach((time, i) => expect(time).toBeCloseTo(i / 60))
  })
})
