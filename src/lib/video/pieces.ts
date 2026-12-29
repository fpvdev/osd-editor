import type { Clip } from './clips'
import type { Composer } from './compose'
import type { Sample, Track, Video } from './readVideo'

/** Seconds of a file. */
export interface Range {
  from: number
  to: number
}

/** A part of a file that is saved, with the OSD for it. */
export interface Piece extends Range {
  video: Video
  /** 1 saves every frame, 2 every second one. */
  frameStep: number
  composer: Composer
}

/** Seconds of one of the clips. */
export interface ClipCut extends Range {
  clip: Clip
}

/** Finds which seconds of the files are between two moments, as if the files were one. */
export function cutClips(clips: Clip[], { from, to }: Range): ClipCut[] {
  let start = 0

  return clips.flatMap((clip) => {
    const { duration } = clip.video
    const cut = { clip, from: Math.max(0, from - start), to: Math.min(duration, to - start) }

    start += duration

    return cut.from < cut.to ? [cut] : []
  })
}

const inOrder = (samples: Sample[]) => samples.toSorted((a, b) => a.time - b.time)

/** The frames that are shown in a range, in this order. */
export function framesIn({ samples, timescale }: Track, { from, to }: Range) {
  const first = Math.round(from * timescale)
  const end = Math.round(to * timescale)

  return inOrder(samples.filter(({ time }) => time >= first && time < end))
}

/** Moves a range to the edges of frames, so that all saved frames last equally long. */
export function alignPiece<T extends Piece>(piece: T): T {
  const { video } = piece.video
  const frames = framesIn(video, piece)
  const extraFrames = frames.length % piece.frameStep
  const last = frames.at(-1 - extraFrames) ?? frames.at(-1)

  if (!last) {
    return piece
  }

  return {
    ...piece,
    from: frames[0].time / video.timescale,
    to: (last.time + last.duration) / video.timescale,
  }
}

/** A piece and the second of the saved video where it begins. */
export type PlacedPiece = Piece & { start: number }

/** Puts pieces in a row, as they follow each other in the saved video. */
export function placePieces(pieces: Piece[]) {
  const placed: PlacedPiece[] = []
  let duration = 0

  for (const piece of pieces.map(alignPiece)) {
    placed.push({ ...piece, start: duration })
    duration += piece.to - piece.from
  }

  return { placed, duration }
}

/** Keeps a moment that is right at the edge of a frame in it. */
const EDGE = 1e-6

/** How many frames begin before a time. */
export const framesBefore = (time: number, framerate: number) => Math.ceil(time * framerate - EDGE)

/** The seconds of a file for which frames are saved. Without a frame rate they are its own frames. */
export function momentsOf({ video, from, to, start }: PlacedPiece, framerate: number | null) {
  if (framerate === null) {
    return framesIn(video.video, { from, to }).map(({ time }) => time / video.video.timescale)
  }

  // All pieces are in one row of frames, so the frames last equally long where pieces meet.
  const first = framesBefore(start, framerate)
  const count = framesBefore(start + to - from, framerate) - first

  return Array.from({ length: count }, (_, i) => (first + i) / framerate - start + from)
}

/** Some of the frames can be outside of the shown time, so the length of the video does not help. */
export function framerateOf({ video: { samples, timescale } }: Video) {
  const ticks = samples.reduce((sum, { duration }) => sum + duration, 0)

  return (samples.length * timescale) / ticks
}

const isSame = (a: Uint8Array | undefined, b: Uint8Array | undefined) =>
  a?.length === b?.length && (a?.every((value, i) => value === b?.[i]) ?? true)

/** One file can hold only one size of the picture and one kind of sound. */
export const canJoin = (clips: Clip[]) =>
  clips.every(({ video: { video, audio } }) => {
    const first = clips[0].video

    return (
      video.width === first.video.width &&
      video.height === first.video.height &&
      audio?.timescale === first.audio?.timescale &&
      isSame(audio?.description, first.audio?.description)
    )
  })
