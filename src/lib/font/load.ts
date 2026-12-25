import type { History } from '../edit/history'
import { firmwareInName, guessFirmware, type Firmware } from '../symbols'

import { findFonts, isZip, unzipFonts, type ArchivedFont, type FontFile } from './archive'
import { joinPages, parseFont } from './parse'
import { FontError, type OsdFont } from './types'

export interface LoadedFont {
  name: string
  font: OsdFont
  /** Guessed from the name when missing. */
  firmware?: Firmware
  /** Set when the font was kept in the browser. */
  recent?: { id: string; history: History }
}

/** Asks which font of an archive to open. Returns null when the user changes their mind. */
export type ChooseFont = (fonts: ArchivedFont[]) => Promise<ArchivedFont | null>

async function open(files: FontFile[], choose: ChooseFont): Promise<LoadedFont | null> {
  if (!files.some(({ bytes }) => isZip(bytes))) {
    return {
      name: files[0].path,
      font: joinPages(files.map(({ bytes }) => parseFont(bytes))),
    }
  }

  const fonts = findFonts(
    files.flatMap((file) => (isZip(file.bytes) ? unzipFonts(file.bytes, file.path) : file)),
  )

  if (fonts.length === 0) {
    throw new FontError('There are no OSD fonts in this archive.')
  }

  const chosen = fonts.length === 1 ? fonts[0] : await choose(fonts)

  if (!chosen) {
    return null
  }

  const { name, archive, files: pages } = chosen
  const font = joinPages(pages.map(parseFont))

  if (!archive) {
    return { name, font }
  }

  return {
    name: fonts.length === 1 ? archive : `${archive.replace(/\.zip$/i, '')} / ${name}`,
    font,
    firmware: firmwareInName(name) ?? guessFirmware(archive, font),
  }
}

export async function loadFiles(files: File[], choose: ChooseFont) {
  const sorted = files.toSorted(
    (a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name),
  )

  const contents = sorted.map(async (file) => ({
    path: file.name,
    bytes: new Uint8Array(await file.arrayBuffer()),
  }))

  return open(await Promise.all(contents), choose)
}

/** GitHub page links have no CORS headers, so they are pointed at the raw file host. */
export function toRawUrl(input: string): URL {
  let url: URL

  try {
    url = new URL(input.trim())
  } catch {
    throw new FontError('Enter a full link, starting with https://')
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new FontError('Only http and https links are supported.')
  }

  if (url.hostname === 'drive.google.com') {
    throw new FontError(
      'Google Drive does not let other sites open its files. Download the file there and open it here.',
    )
  }

  const github =
    url.hostname === 'github.com' && /^\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/.exec(url.pathname)

  return github ? new URL(`https://raw.githubusercontent.com/${github[1]}/${github[2]}`) : url
}

export async function loadUrl(input: string, choose: ChooseFont, signal?: AbortSignal) {
  const url = toRawUrl(input)
  let response: Response

  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (signal?.aborted) {
      throw error
    }

    throw new FontError(
      'Could not download the font. The site may block access from other pages. Download the file and open it here instead.',
    )
  }

  if (!response.ok) {
    throw new FontError(`The server responded with ${response.status}.`)
  }

  const bytes = new Uint8Array(await response.arrayBuffer())
  const path = decodeURIComponent(url.pathname.split('/').pop() || url.hostname)

  return open([{ path, bytes }], choose)
}
