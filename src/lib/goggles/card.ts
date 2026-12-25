import type { ExportTarget } from '../export'

import { GogglesError, type FontFile } from './types'
import { addFont } from './walksnail'

declare global {
  interface Window {
    /** Chromium only. */
    showDirectoryPicker?: (options: {
      id: string
      mode: 'readwrite'
    }) => Promise<FileSystemDirectoryHandle>
  }
}

/** The goggles that read fonts from an SD card. */
export type CardTarget = Exclude<ExportTarget, 'haloos'>

const FONT_FOLDER = 'userfont'
const FONT_LIST = 'font_update.ini'
const WALKSNAIL_RECORDING = /^Avatar.*\.(mp4|osd|srt)$/i
const HDZERO_RECORDING = /^hdz_/i
const DJI_RECORDING = /^DJIG\d+/i
const WTFOS_FONT = /^font(_.*)?\.(png|bin)$/i

const isError = (error: unknown, name: string) =>
  error instanceof DOMException && error.name === name

export const canUseCard = () => window.showDirectoryPicker !== undefined

/** Asks for the SD card. Returns null when the dialog is closed without a choice. */
export async function chooseCard(): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await window.showDirectoryPicker!({ id: 'goggles-card', mode: 'readwrite' })
  } catch (error) {
    if (isError(error, 'AbortError')) {
      return null
    }

    throw error
  }
}

async function readFile(folder: FileSystemDirectoryHandle, name: string): Promise<Uint8Array> {
  try {
    const file = await (await folder.getFileHandle(name)).getFile()

    return new Uint8Array(await file.arrayBuffer())
  } catch (error) {
    if (isError(error, 'NotFoundError')) {
      return new Uint8Array()
    }

    throw error
  }
}

/** Creates the folders of the path. */
async function writeFile(root: FileSystemDirectoryHandle, path: string, bytes: Uint8Array) {
  const folders = path.split('/')
  const name = folders.pop()!
  let folder = root

  for (const part of folders) {
    folder = await folder.getDirectoryHandle(part, { create: true })
  }

  const file = await folder.getFileHandle(name, { create: true })
  const stream = await file.createWritable()

  await stream.write(new Uint8Array(bytes))
  await stream.close()
}

/** One character per byte keeps names in any encoding as they are. */
const toText = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => String.fromCharCode(byte)).join('')

const toBytes = (text: string) => Uint8Array.from(text, (character) => character.charCodeAt(0))

function describe(error: unknown) {
  if (isError(error, 'NotAllowedError')) {
    return 'The browser did not get access to the card. Try again and allow it to save changes.'
  }

  if (isError(error, 'QuotaExceededError')) {
    return 'There is no space left on the card.'
  }

  return 'Could not write to the card. Check that it is in the reader and not locked, and try again.'
}

/** Turns the errors of the browser into advice. */
async function explainErrors<T>(task: () => Promise<T>): Promise<T> {
  try {
    return await task()
  } catch (error) {
    throw error instanceof GogglesError ? error : new GogglesError(describe(error))
  }
}

const isFontFolder = (name: string) => name.toLowerCase() === FONT_FOLDER

async function hasEntry(
  folder: FileSystemDirectoryHandle | null,
  isKnown: (name: string) => boolean,
): Promise<boolean> {
  if (!folder) {
    return false
  }

  for await (const name of folder.keys()) {
    if (isKnown(name)) {
      return true
    }
  }

  return false
}

/** Returns null when there is no such folder. */
async function findFolder(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<FileSystemDirectoryHandle | null> {
  try {
    let folder = root

    for (const part of path.split('/')) {
      folder = await folder.getDirectoryHandle(part)
    }

    return folder
  } catch (error) {
    if (isError(error, 'NotFoundError') || isError(error, 'TypeMismatchError')) {
      return null
    }

    throw error
  }
}

const isWalksnailCard = async (card: FileSystemDirectoryHandle) =>
  isFontFolder(card.name) ||
  (await hasEntry(card, (name) => isFontFolder(name) || WALKSNAIL_RECORDING.test(name)))

/** Old firmware keeps the recordings in "movies", a name that other folders have too. */
const isHdzeroCard = async (card: FileSystemDirectoryHandle) =>
  (await findFolder(card, 'DCIM/100HDZRO')) !== null ||
  (await findFolder(card, 'resource/OSD')) !== null ||
  (await hasEntry(await findFolder(card, 'movies'), (name) => HDZERO_RECORDING.test(name)))

const isWtfosCard = async (card: FileSystemDirectoryHandle) =>
  (await hasEntry(card, (name) => WTFOS_FONT.test(name))) ||
  (await hasEntry(await findFolder(card, 'DCIM/100MEDIA'), (name) => DJI_RECORDING.test(name)))

const CARD_CHECKS: Record<CardTarget, (card: FileSystemDirectoryHandle) => Promise<boolean>> = {
  walksnail: isWalksnailCard,
  hdzero: isHdzeroCard,
  wtfos: isWtfosCard,
  'wtfos-bin': isWtfosCard,
}

/** What the goggles leave on their card, to tell why a folder does not look like it. */
export const CARD_SIGNS: Record<CardTarget, string> = {
  walksnail: 'recordings from Walksnail goggles and no userfont folder',
  hdzero: 'recordings from HDZero goggles and no resource/OSD folder',
  wtfos: 'recordings from DJI goggles and no fonts',
  'wtfos-bin': 'recordings from DJI goggles and no fonts',
}

/** The browser does not tell a card from a folder, so this looks for what the goggles leave on it. */
export const isGogglesCard = (card: FileSystemDirectoryHandle, target: CardTarget) =>
  explainErrors(() => CARD_CHECKS[target](card))

/** Adds a Walksnail font to the card and keeps the fonts that it has. */
async function addWalksnailFont(card: FileSystemDirectoryHandle, name: string, files: FontFile[]) {
  const folder = isFontFolder(card.name)
    ? card
    : await card.getDirectoryHandle(FONT_FOLDER, { create: true })

  const list = toText(await readFile(folder, FONT_LIST)).replace(/^\xEF\xBB\xBF/, '')
  const newList = addFont(list, name)

  for (const { path, bytes } of files) {
    await writeFile(folder, path.replace(`${FONT_FOLDER}/`, ''), bytes)
  }

  await writeFile(folder, FONT_LIST, toBytes(newList))
}

/** Writes the font files. All goggles but Walksnail find them by their names. */
export const installOnCard = (
  card: FileSystemDirectoryHandle,
  target: CardTarget,
  name: string,
  files: FontFile[],
) =>
  explainErrors(async () => {
    if (target === 'walksnail') {
      await addWalksnailFont(card, name, files)

      return
    }

    for (const { path, bytes } of files) {
      await writeFile(card, path, bytes)
    }
  })
