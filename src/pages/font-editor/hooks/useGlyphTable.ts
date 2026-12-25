import { useMemo, useState } from 'react'

import { GLYPHS_PER_PAGE, type OsdFont } from '@/lib/font/types'
import type { Firmware } from '@/lib/symbols'
import { searchGlyphs } from '@/lib/symbols/search'

import { useCompact } from './useCompact'

export const BACKDROPS = [
  { className: 'backdrop-checker', label: 'Checkerboard' },
  { className: 'backdrop-sky', label: 'Sky' },
  { className: 'backdrop-field', label: 'Grass' },
  { className: 'backdrop-black', label: 'Black' },
]

export const SCALES = [1, 1.5, 2, 3]

const FIRST_LETTER = 0x41
const PAGE_MAX_WIDTH = 1280
const SPACE_AROUND_GRID = 300
const SPACE_AROUND_COMPACT_GRID = 72

function largestFittingScale(rowWidth: number, isCompact: boolean) {
  const space = isCompact ? SPACE_AROUND_COMPACT_GRID : SPACE_AROUND_GRID
  const available = Math.min(window.innerWidth, PAGE_MAX_WIDTH) - space

  return SCALES.findLast((scale) => scale * rowWidth <= available) ?? available / rowWidth
}

/** The page, the search and the selected glyph of the glyph table. */
export function useGlyphTable(font: OsdFont, firmware: Firmware) {
  const isCompact = useCompact()
  const [selected, setSelected] = useState(FIRST_LETTER)
  const [page, setPage] = useState(0)
  const [query, setQuery] = useState('')
  const [backdrop, setBackdrop] = useState(BACKDROPS[0].className)
  const [chosenScale, setChosenScale] = useState<number | null>(null)
  const columns = isCompact ? 8 : 16
  const search = query.trim().toLowerCase()

  const indices = useMemo(
    () => searchGlyphs(font, firmware, page, search),
    [font, firmware, page, search],
  )

  const select = (index: number) => {
    setSelected(index)
    setPage(Math.floor(index / GLYPHS_PER_PAGE))
  }

  /** Keeps the place of the selected glyph on the page. */
  const changePage = (next: number) => {
    setPage(next)
    setSelected((index) => next * GLYPHS_PER_PAGE + (index % GLYPHS_PER_PAGE))
  }

  return {
    isCompact,
    columns,
    indices,
    selected,
    select,
    page,
    changePage,
    query,
    setQuery,
    isSearching: search !== '',
    backdrop,
    setBackdrop,
    scale: chosenScale ?? largestFittingScale(font.tile.width * columns, isCompact),
    setScale: setChosenScale,
  }
}

export type GlyphTableState = ReturnType<typeof useGlyphTable>
