import { describe, expect, it } from 'vitest'

import { HD_53 } from '../../osd/display'
import { WTFOS_50, WTFOS_60 } from '../../osd/goggles'
import { readRecording } from '../readRecording'

const HEART = 0x103

function createFile(size: number, mark: string) {
  const view = new DataView(new ArrayBuffer(size))

  for (const [i, letter] of [...mark].entries()) {
    view.setUint8(i, letter.charCodeAt(0))
  }

  return view
}

/** Has one frame with a character in the last cell that is used. */
function createWtfosFile(version: 1 | 2, x: number, y: number) {
  const header = version === 1 ? 18 : 22
  const view = createFile(header + 8 + 60 * 22 * 2, 'MSPOSD')

  view.setUint16(7, version, true)

  for (const [i, value] of [50, 18, 24, 36].entries()) {
    view.setUint8(9 + i, value)
  }

  view.setUint16(13, 120, true)
  view.setUint16(15, 80, true)

  if (version === 1) {
    view.setUint8(17, 2)
  } else {
    for (const [i, letter] of [...'INAV'].entries()) {
      view.setUint8(17 + i, letter.charCodeAt(0))
    }
  }

  view.setUint32(header, 30, true)
  view.setUint32(header + 4, 60 * 22, true)
  view.setUint16(header + 8 + (x * 22 + y) * 2, HEART, true)

  return view.buffer
}

/** The places of a frame that are not empty. */
const shownIn = (glyphs: Uint16Array) => [...glyphs.entries()].filter(([, glyph]) => glyph > 0)

describe('readRecording', () => {
  it('reads the frames of Walksnail and leaves out one that is not whole', () => {
    const frame = 4 + 53 * 20 * 2
    const view = createFile(40 + frame * 2 + 10, 'BTFL')

    view.setUint16(36, 53, true)
    view.setUint16(38, 20, true)
    view.setUint32(40 + frame, 1500, true)
    view.setUint16(40 + frame + 4, 0x20, true)
    view.setUint16(40 + frame + 4 + (2 * 53 + 7) * 2, HEART, true)

    const { firmware, display, times, glyphsOf } = readRecording(view.buffer)

    expect(firmware).toBe('betaflight')
    expect(display).toBe(HD_53)
    expect(times).toEqual([0, 1.5])
    expect(shownIn(glyphsOf(1))).toEqual([[2 * 53 + 7, HEART]])
  })

  it('leaves out the end of a damaged file', () => {
    const frame = 4 + 53 * 20 * 2
    const view = createFile(40 + frame * 4, 'BTFL')

    view.setUint32(40, 100, true)
    view.setUint32(40 + frame, 200, true)

    expect(readRecording(view.buffer).times).toEqual([0.1, 0.2])
  })

  it('leaves out only the damaged frames', () => {
    const frame = 4 + 53 * 20 * 2
    const written = [100, 200, 0, 300, 9000, 400, 400, 500, 0xffffffff]
    const view = createFile(40 + frame * written.length, 'BTFL')

    for (const [i, time] of written.entries()) {
      view.setUint32(40 + frame * i, time, true)
    }

    expect(readRecording(view.buffer).times).toEqual([0.1, 0.2, 0.3, 0.4, 0.5])
  })

  it.each([1, 2] as const)('reads version %i of msp-osd', (version) => {
    const { firmware, display, times, glyphsOf } = readRecording(createWtfosFile(version, 49, 17))

    expect(firmware).toBe('inav')
    expect(display).toEqual(WTFOS_50)
    expect(times).toEqual([0.5])
    expect(shownIn(glyphsOf(0))).toEqual([[17 * 50 + 49, HEART]])
  })

  it('shows all characters when the header has a smaller grid', () => {
    expect(readRecording(createWtfosFile(2, 59, 21)).display).toBe(WTFOS_60)
  })

  it('refuses other files', () => {
    expect(() => readRecording(new ArrayBuffer(10))).toThrow('empty')
    expect(() => readRecording(createFile(100, 'BTFL').buffer)).toThrow('damaged')
  })
})
