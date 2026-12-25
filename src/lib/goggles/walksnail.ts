import { FHD_TILE, HD_TILE } from '../font/types'

import { GogglesError } from './types'

interface Section {
  /** Missing for the lines before the first section. */
  title: string | null
  lines: string[]
}

/** The goggles do not show more. */
const MAX_FONTS = 16

const CONFIG = 'config'
const TITLE = /^\s*\[(.*)\]\s*$/
const COUNT = /^\s*count\s*=/i
const ENTRY = /^\s*\d+\s*=\s*(.*?)\s*$/

function readSections(ini: string): Section[] {
  const sections: Section[] = [{ title: null, lines: [] }]

  for (const line of ini.split(/\r?\n/)) {
    const title = TITLE.exec(line)?.[1].trim()

    if (title !== undefined) {
      sections.push({ title, lines: [] })
    } else if (line.trim() !== '') {
      sections.at(-1)!.lines.push(line)
    }
  }

  return sections
}

const fontSection = (name: string): Section => ({
  title: name,
  lines: [
    'fcid=',
    `font_width_720=${HD_TILE.width}`,
    `font_height_720=${HD_TILE.height}`,
    `font_width_1080=${FHD_TILE.width}`,
    `font_height_1080=${FHD_TILE.height}`,
    `imgname_720=${name}_24.png`,
    `imgname_1080=${name}_36.png`,
    'x_offset=0',
    'y_offset=0',
  ],
})

/** The card does not tell the case of file names apart. */
const isSame = (a: string | null, b: string) => a?.toLowerCase() === b.toLowerCase()

/** Adds a font to the text of font_update.ini and keeps the other fonts. */
export function addFont(ini: string, name: string): string {
  const [start, ...sections] = readSections(ini)
  const config = sections.find(({ title }) => isSame(title, CONFIG))?.lines ?? []
  const settings = config.filter((line) => !COUNT.test(line) && !ENTRY.test(line))
  const names = config.map((line) => ENTRY.exec(line)?.[1]).filter((entry) => entry)
  const known = names.findIndex((entry) => isSame(entry!, name))

  if (known === -1 && names.length >= MAX_FONTS) {
    throw new GogglesError(
      `The card already has ${MAX_FONTS} fonts, and the goggles do not show more. Give this font the name of one on the card to replace it.`,
    )
  }

  names.splice(known === -1 ? names.length : known, 1, name)

  const list: Section = {
    title: CONFIG,
    lines: [`count=${names.length}`, ...names.map((entry, i) => `${i + 1}=${entry}`), ...settings],
  }

  const others = sections.filter(({ title }) => !isSame(title, CONFIG) && !isSame(title, name))

  return [
    ...start.lines,
    ...[list, ...others, fontSection(name)].flatMap(({ title, lines }) => [
      `[${title}]`,
      ...lines,
      '',
    ]),
  ].join('\r\n')
}
