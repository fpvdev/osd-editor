import { resizeGlyph } from '../font/convert'
import { GLYPHS_PER_PAGE, type OsdFont } from '../font/types'
import { glyphCharacter, glyphSymbols, symbolCode, symbolName, type Firmware } from '../symbols'

import type { GlyphChanges } from './history'

export type GlyphGroup = 'text' | 'units' | 'battery' | 'arrows' | 'horizon' | 'logo' | 'icons'

export const GLYPH_GROUPS: { id: GlyphGroup; label: string }[] = [
  { id: 'text', label: 'Text' },
  { id: 'units', label: 'Units' },
  { id: 'battery', label: 'Battery' },
  { id: 'arrows', label: 'Arrows' },
  { id: 'horizon', label: 'Horizon and compass' },
  { id: 'logo', label: 'Logos' },
  { id: 'icons', label: 'Other icons' },
]

const UNITS =
  /^SYM_(VOLT|AMP|WATT|KILOWATT|MW|MILLIOHM|KM|MI|NM|MILES|M|FT|F|C|TEMP_[FC]|DEGREES(_[FC])?|DEGR|DB|DBM|[AW]H(_(KM|MI|NM))?|AH_V_(FT|M)_[01]|MAH(_\w+)?|(ALT|DIST)_K?(M|FT|MI|NM)|(3D_)?(KMH|MPH|KT)|KPH|KN|MPS|MS|FTPS|FTS|FS|FTSEC|FTMIN|100FTM|RPM|DPS|PCNT|KILO)$/

export function glyphGroup(firmware: Firmware, index: number): GlyphGroup | null {
  if (!symbolName(firmware, index)) {
    return null
  }

  const name = glyphSymbols(firmware, index)[0]?.constant.replace(/ \+ \d+$/, '') ?? ''
  const isText = /BLANK|HYPHEN|GPS_(MINUTE|SECOND)|_DOT$|DIG_OFS/.test(name)

  if (isText || glyphCharacter(firmware, index)) {
    return 'text'
  }

  if (UNITS.test(name)) {
    return 'units'
  }

  if (name.includes('LOGO')) {
    return 'logo'
  }

  if (/BATT_|_PB_/.test(name)) {
    return 'battery'
  }

  if (/SYM_AH_|SIDEBAR|STICK_OVERLAY|HEADING_/.test(name)) {
    return 'horizon'
  }

  if (/ARROW|DECORATION|CARDINAL/.test(name)) {
    return 'arrows'
  }

  return 'icons'
}

interface FontOf {
  firmware: Firmware
  font: OsdFont
}

/** Markers are named after the side they stand on in one firmware and the side they point to in another. */
const AMBIGUOUS_LABEL = /^Horizon marker/

const glyphKeys = (firmware: Firmware, index: number) => {
  const character = glyphCharacter(firmware, index)

  const labels = glyphSymbols(firmware, index)
    .map(({ label }) => label)
    .filter((label) => !AMBIGUOUS_LABEL.test(label))

  return character ? [`character ${character}`, ...labels] : labels
}

/** Pairs glyphs that mean the same thing, even when the two fonts are for different firmwares. */
export function matchGlyphs(
  target: FontOf,
  source: FontOf,
  groups: ReadonlySet<GlyphGroup>,
): [targetIndex: number, sourceIndex: number][] {
  const indices = target.font.glyphs
    .map((_, index) => index)
    .filter((index) => {
      const group = glyphGroup(target.firmware, index)

      return group !== null && groups.has(group)
    })

  const has = (index: number) => index < source.font.glyphs.length

  if (target.firmware === source.firmware) {
    return indices.filter(has).map((index) => [index, index])
  }

  const codes = new Map<string, number>()

  source.font.glyphs.forEach((_, index) => {
    if (symbolCode(source.firmware, index) !== index) {
      return
    }

    for (const key of glyphKeys(source.firmware, index)) {
      if (!codes.has(key)) {
        codes.set(key, index)
      }
    }
  })

  return indices.flatMap((index): [number, number][] => {
    const code = glyphKeys(target.firmware, index)
      .map((key) => codes.get(key))
      .find((found) => found !== undefined)

    if (code === undefined) {
      return []
    }

    const hasOwnPages = target.firmware !== 'inav' && source.firmware !== 'inav'
    const page = Math.floor(index / GLYPHS_PER_PAGE)

    if (!hasOwnPages) {
      return target.firmware === 'inav' || page === 0 ? [[index, code]] : []
    }

    const sourceIndex = code + page * GLYPHS_PER_PAGE

    return has(sourceIndex) ? [[index, sourceIndex]] : []
  })
}

export function copyGlyphs(
  target: OsdFont,
  source: OsdFont,
  pairs: [targetIndex: number, sourceIndex: number][],
): GlyphChanges {
  return new Map(
    pairs.map(([targetIndex, sourceIndex]) => [
      targetIndex,
      resizeGlyph(source.glyphs[sourceIndex], source.tile, target.tile),
    ]),
  )
}
