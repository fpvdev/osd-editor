/** MP4 and MOV files consist of boxes, which have a size, a name of four letters and a content. */

export class VideoError extends Error {}

export interface Box {
  name: string
  /** The content without the header. */
  view: DataView
}

const HEADER = 8
const LONG_HEADER = 16

const nameAt = (view: DataView, at: number) =>
  String.fromCharCode(...new Uint8Array(view.buffer, view.byteOffset + at, 4))

export const part = (view: DataView, at: number, length = view.byteLength - at) =>
  new DataView(view.buffer, view.byteOffset + at, length)

export const bytesOf = (view: DataView) =>
  new Uint8Array(view.buffer, view.byteOffset, view.byteLength)

function readHeader(view: DataView, at: number, rest: number) {
  const short = view.getUint32(at)
  const isLong = short === 1 && at + LONG_HEADER <= view.byteLength

  return {
    name: nameAt(view, at + 4),
    header: isLong ? LONG_HEADER : HEADER,
    // Zero means that the box goes to the end of the file.
    size: isLong ? Number(view.getBigUint64(at + HEADER)) : short || rest,
  }
}

export function readBoxes(view: DataView, start = 0): Box[] {
  const boxes: Box[] = []
  let at = start

  while (at + HEADER <= view.byteLength) {
    const { name, header, size } = readHeader(view, at, view.byteLength - at)

    if (size < header || at + size > view.byteLength) {
      break
    }

    boxes.push({ name, view: part(view, at + header, size - header) })
    at += size
  }

  return boxes
}

/** Goes down by the names. */
export function findBox(view: DataView, ...path: string[]): DataView | null {
  let current: DataView | null = view

  for (const name of path) {
    current = current && (readBoxes(current).find((box) => box.name === name)?.view ?? null)
  }

  return current
}

export async function readPart(file: Blob, start: number, end: number) {
  return new DataView(await file.slice(start, end).arrayBuffer())
}

/** Reads one of the outer boxes and skips the video itself. */
export async function readOuterBox(file: Blob, name: string): Promise<DataView | null> {
  let at = 0

  while (at + HEADER <= file.size) {
    const view = await readPart(file, at, at + LONG_HEADER)
    const box = readHeader(view, 0, file.size - at)

    if (box.size < box.header) {
      return null
    }

    if (box.name === name) {
      return readPart(file, at + box.header, at + box.size)
    }

    at += box.size
  }

  return null
}

type Content = number[] | Uint8Array

export const u8 = (...values: number[]) => values.map((value) => value & 0xff)
export const u16 = (...values: number[]) => values.flatMap((value) => u8(value >> 8, value))

export const u32 = (...values: number[]) =>
  values.flatMap((value) => u8(value >>> 24, value >>> 16, value >>> 8, value))

export const u64 = (value: number) => u32(Math.floor(value / 2 ** 32), value % 2 ** 32)
export const letters = (text: string) => [...text].map((letter) => letter.charCodeAt(0))

export function joinBytes(contents: Content[]) {
  const joined = new Uint8Array(contents.reduce((total, { length }) => total + length, 0))
  let at = 0

  for (const content of contents) {
    joined.set(content, at)
    at += content.length
  }

  return joined
}

export function writeBox(name: string, ...contents: Content[]) {
  const content = joinBytes(contents)

  return joinBytes([u32(content.length + HEADER), letters(name), content])
}

/** Many boxes begin with a version and flags. */
export const writeFullBox = (
  name: string,
  { version = 0, flags = 0 }: { version?: number; flags?: number },
  ...contents: Content[]
) => writeBox(name, u32(version * 2 ** 24 + flags), ...contents)
