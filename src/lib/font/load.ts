import { joinPages, parseFont } from './parse'
import type { Firmware } from '../symbols'
import { FontError, type OsdFont } from './types'

export interface LoadedFont {
  name: string
  font: OsdFont
  /** Known only for fonts created here. */
  firmware?: Firmware
}

export async function loadFiles(files: File[]): Promise<LoadedFont> {
  const sorted = files.toSorted(
    (a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name),
  )
  const fonts = await Promise.all(
    sorted.map(async (file) => parseFont(new Uint8Array(await file.arrayBuffer()))),
  )
  return { name: sorted[0].name, font: joinPages(fonts) }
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
  const github =
    url.hostname === 'github.com' && url.pathname.match(/^\/([^/]+\/[^/]+)\/(?:blob|raw)\/(.+)$/)
  return github ? new URL(`https://raw.githubusercontent.com/${github[1]}/${github[2]}`) : url
}

export async function loadUrl(input: string, signal?: AbortSignal): Promise<LoadedFont> {
  const url = toRawUrl(input)
  let response: Response
  try {
    response = await fetch(url, { signal })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new FontError(
      'Could not download the font. The site may block access from other pages. Download the file and open it here instead.',
    )
  }
  if (!response.ok) throw new FontError(`The server responded with ${response.status}.`)

  const bytes = new Uint8Array(await response.arrayBuffer())
  const name = decodeURIComponent(url.pathname.split('/').pop() || url.hostname)
  return { name, font: parseFont(bytes) }
}
