import { FontError } from '../font/types'
import { DEFAULT_TYPEFACE, SUBSET_NAMES, type Typeface } from './typefaces'

const LIST_URL = 'https://api.fontsource.org/v1/fonts'
const FILES_URL = 'https://cdn.jsdelivr.net/fontsource/fonts'
const PREFERRED_WEIGHT = 600

/** Typefaces that stay readable at the size of an OSD glyph. */
const SUGGESTED = [
  'jost',
  'montserrat',
  'inter',
  'rajdhani',
  'exo-2',
  'oxanium',
  'chakra-petch',
  'orbitron',
  'michroma',
  'russo-one',
  'jetbrains-mono',
  'share-tech-mono',
  'vt323',
  'press-start-2p',
]

export interface FontsourceFont {
  id: string
  family: string
  subsets: string[]
  weights: number[]
  styles: string[]
  category: string
}

export interface CatalogTypeface extends Typeface {
  id: string
  category: string
  isSuggested: boolean
}

const hasLetters = ({ id, subsets, styles, category }: FontsourceFont) =>
  subsets.includes('latin') &&
  styles.includes('normal') &&
  category !== 'icons' &&
  !id.startsWith('yakuhan')

function toTypeface({ id, family, subsets, weights, category }: FontsourceFont): CatalogTypeface {
  const weight = weights.reduce((best, next) =>
    Math.abs(next - PREFERRED_WEIGHT) < Math.abs(best - PREFERRED_WEIGHT) ? next : best,
  )
  const fileOf = (subset: string) => `${FILES_URL}/${id}@latest/${subset}-${weight}-normal.woff2`
  const file: Typeface =
    family === DEFAULT_TYPEFACE.label
      ? DEFAULT_TYPEFACE
      : {
          label: family,
          family: `OSD ${family}`,
          source: fileOf('latin'),
          subsets: Object.fromEntries(
            SUBSET_NAMES.filter((name) => subsets.includes(name)).map((name) => [
              name,
              fileOf(name),
            ]),
          ),
        }
  return { ...file, id, category, isSuggested: SUGGESTED.includes(id) }
}

/** Lists the usable typefaces, the suggested ones first. */
export function toCatalog(fonts: FontsourceFont[]): CatalogTypeface[] {
  const typefaces = fonts.filter(hasLetters).map(toTypeface)
  const suggested = SUGGESTED.flatMap(
    (id) => typefaces.find((typeface) => typeface.id === id) ?? [],
  )
  const others = typefaces.filter(({ isSuggested }) => !isSuggested)
  return [...suggested, ...others.sort((a, b) => a.label.localeCompare(b.label))]
}

let catalog: Promise<CatalogTypeface[]> | null = null

export function loadCatalog(): Promise<CatalogTypeface[]> {
  catalog ??= fetch(LIST_URL)
    .then((response) => {
      if (!response.ok) throw new FontError(`The server responded with ${response.status}.`)
      return response.json()
    })
    .then(toCatalog)
    .catch((error) => {
      catalog = null
      throw error
    })
  return catalog
}

/** Finds typefaces by the words of their name or category. Names that start alike go first. */
export function searchCatalog(typefaces: CatalogTypeface[], query: string): CatalogTypeface[] {
  const text = query.trim().toLowerCase()
  if (!text) return typefaces
  const words = text.split(/\s+/)
  const found = typefaces.filter(({ label, category }) => {
    const known = `${label} ${category}`.toLowerCase()
    return words.every((word) => known.includes(word))
  })
  const startsAlike = ({ label }: CatalogTypeface) => label.toLowerCase().startsWith(text)
  return [...found.filter(startsAlike), ...found.filter((typeface) => !startsAlike(typeface))]
}
