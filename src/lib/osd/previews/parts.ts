import type { Firmware } from '../../symbols'
import { HD_53, placeGlyphs, type Write } from '../display'
import { limitPages, symbolText, type Placement } from '../firmware'
import type { Scene } from '../scene'

/** A screen that shows a font of some firmware in use. */
export interface Preview {
  id: string
  label: string
  hasLogo?: boolean
  scene: Scene
}

/** Column, row and the look of the element. */
export type Places<Id extends string> = Partial<Record<Id, [x: number, y: number, type?: number]>>

export const placeElements = <Id extends string>(places: Places<Id>) =>
  Object.entries<[number, number, number?] | undefined>(places).flatMap(
    ([id, place]): Placement<Id>[] =>
      place ? [{ id: id as Id, x: place[0], y: place[1], type: place[2] }] : [],
  )

/** A screen without elements that change. */
export const stillScene = (writesFor: (fontPages: number) => Write[]): Scene => ({
  display: HD_53,
  blinkPeriod: 1,
  start: (_, fontPages) => {
    const drawn = limitPages([{ id: 'text', writes: writesFor(fontPages) }], fontPages)
    const cells = placeGlyphs(drawn, HD_53)

    return () => cells
  },
  horizonAt: () => ({ x: 26, y: 9.5, roll: 0, offset: 0 }),
})

/** Places one text per row. */
export const list = (x: number, y: number, rows: string[], page = 0): Write[] =>
  rows.map((text, i) => ({ x, y: y + i, page, text }))

/** An image of many glyphs that follow each other in the font. */
export function picture(
  firmware: Firmware,
  name: string,
  area: Record<'x' | 'y' | 'width' | 'height', number>,
) {
  const symbol = symbolText(firmware)

  const rows = Array.from({ length: area.height }, (_, row) =>
    Array.from({ length: area.width }, (_, column) => symbol(name, row * area.width + column)).join(
      '',
    ),
  )

  return list(area.x, area.y, rows)
}

export const characterSet = (x: number, y: number, page = 0) =>
  list(
    x,
    y,
    ['!"#$%&\'()*+,-./', '0123456789:;<=>?', '@ABCDEFGHIJKLMNO', 'PQRSTUVWXYZ[\\]^_'],
    page,
  )

export const SAMPLE_TEXT = ['THE QUICK BROWN FOX', 'JUMPS OVER THE LAZY DOG']

/** NAME is a symbol and NAME*3 are three symbols from it on. */
export function symbolRows(
  firmware: Firmware,
  area: { x: number; y: number; width: number },
  names: string,
) {
  const symbol = symbolText(firmware)

  const symbols = names
    .trim()
    .split(/\s+/)
    .flatMap((entry) => {
      const [name, count = '1'] = entry.split('*')

      return Array.from({ length: Number(count) }, (_, i) => symbol(name, i))
    })

  const perRow = Math.floor((area.width + 1) / 2)
  const rows = Array.from({ length: Math.ceil(symbols.length / perRow) }, (_, row) =>
    symbols.slice(row * perRow, (row + 1) * perRow).join(' '),
  )

  return list(area.x, area.y, rows)
}
