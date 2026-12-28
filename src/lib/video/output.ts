import type { Output } from './writeVideo'

export interface SaveJob {
  output: Output
  signal: AbortSignal
  /** Gets a part from 0 to 1 and the last frame. */
  onProgress: (part: number, frame: OffscreenCanvas) => void
}

export interface VideoFile extends Output {
  /** Ends the file. Without a place on the disk it returns the video. */
  close: () => Promise<Blob | null>
  /** Deletes what is written. */
  discard: () => Promise<void>
}

const TYPES = {
  mp4: 'video/mp4',
  mov: 'video/quicktime',
}

export type VideoExtension = keyof typeof TYPES

/** Not in the types of TypeScript yet. */
interface DiskFile extends FileSystemFileHandle {
  remove: () => Promise<void>
}

interface Pickers {
  showDirectoryPicker?: (options: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle>
  showSaveFilePicker?: (options: {
    suggestedName: string
    types: { accept: Record<string, string[]> }[]
  }) => Promise<DiskFile>
}

const pickers = () => window as Pickers

/** Without it the whole video has to fit into the memory. */
export const canWriteToDisk = () => pickers().showSaveFilePicker !== undefined

function createMemoryFile(type: string): VideoFile {
  const parts: { position: number; data: Uint8Array<ArrayBuffer> }[] = []
  let length = 0

  return {
    write: async (data) => {
      parts.push({ position: length, data: data.slice() })
      length += data.length
    },
    replace: async (position, data) => {
      const part = parts.findLast((item) => item.position <= position)!

      part.data.set(data, position - part.position)
    },
    close: async () =>
      new Blob(
        parts.map(({ data }) => data),
        { type },
      ),
    discard: async () => {
      parts.length = 0
    },
  }
}

async function createDiskFile(handle: DiskFile): Promise<VideoFile> {
  const stream = await handle.createWritable()

  return {
    write: (data) => stream.write(data as Uint8Array<ArrayBuffer>),
    replace: (position, data) =>
      stream.write({ type: 'write', position, data: data as Uint8Array<ArrayBuffer> }),
    close: async () => {
      await stream.close()

      return null
    },
    discard: async () => {
      await stream.abort()
      // The browser creates the file as soon as its place is chosen.
      await handle.remove()
    },
  }
}

const hasFile = (folder: FileSystemDirectoryHandle, name: string) =>
  folder.getFileHandle(name).then(
    () => true,
    (cause: unknown) => !(cause instanceof DOMException && cause.name === 'NotFoundError'),
  )

/** Files that are in the folder already stay as they are. */
async function createInFolder(
  folder: FileSystemDirectoryHandle,
  name: string,
  extension: VideoExtension,
) {
  let fileName = `${name}.${extension}`

  for (let i = 2; await hasFile(folder, fileName); i++) {
    fileName = `${name} (${i}).${extension}`
  }

  return createDiskFile((await folder.getFileHandle(fileName, { create: true })) as DiskFile)
}

type CreateFile = (name: string) => Promise<VideoFile>

/**
 * Asks for a place for one file, or for a folder for several. Throws an AbortError when the user
 * changes their mind.
 */
export async function choosePlace(names: string[], extension: VideoExtension): Promise<CreateFile> {
  const type = TYPES[extension]
  const { showSaveFilePicker, showDirectoryPicker } = pickers()

  if (names.length > 1 && showDirectoryPicker) {
    const folder = await showDirectoryPicker.call(window, { mode: 'readwrite' })

    return (name) => createInFolder(folder, name, extension)
  }

  if (names.length === 1 && showSaveFilePicker) {
    const handle = await showSaveFilePicker.call(window, {
      suggestedName: `${names[0]}.${extension}`,
      types: [{ accept: { [type]: [`.${extension}`] } }],
    })

    return () => createDiskFile(handle)
  }

  return async () => createMemoryFile(type)
}
