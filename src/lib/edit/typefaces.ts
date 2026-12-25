import chakraPetch from '@fontsource/chakra-petch/files/chakra-petch-latin-600-normal.woff2?url'
import chakraPetchLatinExt from '@fontsource/chakra-petch/files/chakra-petch-latin-ext-600-normal.woff2?url'
import jostCyrillic from '@fontsource/jost/files/jost-cyrillic-600-normal.woff2?url'
import jost from '@fontsource/jost/files/jost-latin-600-normal.woff2?url'
import jostLatinExt from '@fontsource/jost/files/jost-latin-ext-600-normal.woff2?url'

import { FontError } from '../font/types'

/** Letters that Fontsource keeps in separate files. OSD fonts do not need them, but logos may. */
const SUBSETS = {
  cyrillic: { letters: /[\u0400-\u045f\u0490\u0491\u2116]/, range: 'U+400-45F, U+490-491, U+2116' },
  'latin-ext': { letters: /[\u0100-\u024f\u1e00-\u1eff]/, range: 'U+100-24F, U+1E00-1EFF' },
}

export type Subset = keyof typeof SUBSETS
export const SUBSET_NAMES = Object.keys(SUBSETS) as Subset[]

export interface Typeface {
  label: string
  /** Name the font is registered under in the document. */
  family: string
  source: string | ArrayBuffer
  /** Links to the files with more letters. */
  subsets?: Partial<Record<Subset, string>>
}

/** Comes with the app, so there is always something to draw with. */
export const DEFAULT_TYPEFACE: Typeface = {
  label: 'Chakra Petch',
  family: 'OSD Chakra Petch',
  source: chakraPetch,
  subsets: { 'latin-ext': chakraPetchLatinExt },
}

/** Has the letters that other typefaces lack, such as Cyrillic. */
export const FALLBACK_TYPEFACE: Typeface = {
  label: 'Jost',
  family: 'OSD Jost',
  source: jost,
  subsets: { cyrillic: jostCyrillic, 'latin-ext': jostLatinExt },
}

export const BUNDLED_TYPEFACES = [DEFAULT_TYPEFACE, FALLBACK_TYPEFACE]

const loading = new Map<string, Promise<unknown>>()

function loadFace(key: string, createFace: () => FontFace) {
  const known = loading.get(key)

  if (known) {
    return known
  }

  const face = createFace()
  const promise = face.load().then(() => document.fonts.add(face))

  promise.catch(() => loading.delete(key))
  loading.set(key, promise)

  return promise
}

export const loadTypeface = ({ family, source }: Typeface): Promise<unknown> =>
  loadFace(
    family,
    () => new FontFace(family, typeof source === 'string' ? `url(${source})` : source),
  )

/** Loads the other letters of the text. Those that the typeface lacks come from the fallback. */
export async function loadLetters(typeface: Typeface, text: string) {
  const needed = SUBSET_NAMES.filter((subset) => SUBSETS[subset].letters.test(text))

  const files = needed.flatMap((subset) =>
    [typeface, FALLBACK_TYPEFACE].flatMap(({ family, subsets }) => {
      const url = subsets?.[subset]
      const unicodeRange = SUBSETS[subset].range

      return url
        ? loadFace(
            `${family} ${subset}`,
            () => new FontFace(family, `url(${url})`, { unicodeRange }),
          )
        : []
    }),
  )

  await Promise.allSettled(files)
}

let uploads = 0

export async function typefaceFromFile(file: File): Promise<Typeface> {
  const typeface = {
    label: file.name,
    // Stored fonts keep the name, so it has to be unique after a reload too.
    family: `OSD upload ${Date.now()} ${++uploads}`,
    source: await file.arrayBuffer(),
  }

  try {
    await loadTypeface(typeface)
  } catch {
    throw new FontError('This file is not a typeface. Use TTF, OTF, WOFF or WOFF2.')
  }

  return typeface
}
