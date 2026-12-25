import { expect, test } from 'vitest'

import { addFont } from '../walksnail'

const CARD = `; my fonts
[config]
count = 2
1 = First
2=second
theme=dark

[First]
fcid=BTFL
imgname_720=First_24.png
[second]
imgname_720=second_24.png
`

const linesOf = (ini: string) => ini.split('\r\n').filter((line) => line !== '')

test('a font is added to the ones on the card', () => {
  expect(linesOf(addFont(CARD, 'New')).slice(0, 12)).toEqual([
    '; my fonts',
    '[config]',
    'count=3',
    '1=First',
    '2=second',
    '3=New',
    'theme=dark',
    '[First]',
    'fcid=BTFL',
    'imgname_720=First_24.png',
    '[second]',
    'imgname_720=second_24.png',
  ])
})

test('a font with the same name is replaced', () => {
  const lines = linesOf(addFont(CARD, 'first'))

  expect(lines.slice(2, 5)).toEqual(['count=2', '1=first', '2=second'])
  expect(lines.filter((line) => /^\[first\]$/i.test(line))).toEqual(['[first]'])
  expect(lines).toContain('imgname_1080=first_36.png')
})

test('writing a font twice changes nothing', () => {
  const once = addFont('', 'New')

  expect(linesOf(once).slice(0, 4)).toEqual(['[config]', 'count=1', '1=New', '[New]'])
  expect(addFont(once, 'New')).toBe(once)
})

test('the goggles show 16 fonts', () => {
  const full = Array.from({ length: 16 }, (_, i) => `Font${i}`).reduce(addFont, '')

  expect(() => addFont(full, 'New')).toThrow('16 fonts')
  expect(addFont(full, 'Font3')).toContain('count=16')
})
