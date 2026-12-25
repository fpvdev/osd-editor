import type { OsdFont } from '../font/types'
import type { FontDesign } from './design'

export type GlyphChanges = Map<number, Uint8ClampedArray>

export interface History {
  past: OsdFont[]
  present: OsdFont
  future: OsdFont[]
}

export type HistoryAction =
  { type: 'apply'; changes: GlyphChanges; design?: FontDesign } | { type: 'undo' | 'redo' }

export const startHistory = (font: OsdFont): History => ({ past: [], present: font, future: [] })

export function applyChanges(font: OsdFont, changes: GlyphChanges): OsdFont {
  return { ...font, glyphs: font.glyphs.map((glyph, index) => changes.get(index) ?? glyph) }
}

export function historyReducer(history: History, action: HistoryAction): History {
  const { past, present, future } = history
  switch (action.type) {
    case 'apply':
      if (action.changes.size === 0) return history
      return {
        past: [...past, present],
        present: {
          ...applyChanges(present, action.changes),
          design: { ...present.design, ...action.design },
        },
        future: [],
      }
    case 'undo':
      if (past.length === 0) return history
      return {
        past: past.slice(0, -1),
        present: past[past.length - 1],
        future: [present, ...future],
      }
    case 'redo':
      if (future.length === 0) return history
      return { past: [...past, present], present: future[0], future: future.slice(1) }
  }
}
