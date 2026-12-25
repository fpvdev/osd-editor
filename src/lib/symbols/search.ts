import { GLYPHS_PER_PAGE, type OsdFont } from '../font/types'

import { glyphSymbols, symbolCode, symbolName, type Firmware } from './index'

/** Finds glyphs by their name or by a code such as 0x90. INAV has one set of codes for all pages. */
export function searchGlyphs(font: OsdFont, firmware: Firmware, page: number, query: string) {
  const all = font.glyphs.map((_, index) => index)
  const onPage = all.slice(page * GLYPHS_PER_PAGE, (page + 1) * GLYPHS_PER_PAGE)

  if (!query) {
    return onPage
  }

  const searched = firmware === 'inav' ? all : onPage
  const code = /^0x([0-9a-f]{1,3})$/.exec(query)

  if (code) {
    return searched.filter((index) => symbolCode(firmware, index) === parseInt(code[1], 16))
  }

  return searched.filter((index) => {
    const constants = glyphSymbols(firmware, index).map(({ constant }) => constant)
    const names = [symbolName(firmware, index), ...constants].join(' ')

    return names.toLowerCase().includes(query)
  })
}
