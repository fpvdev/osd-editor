import type { OsdFont } from '../font/types'
import {
  pushState,
  redo,
  startHistory as start,
  undo,
  type History as AnyHistory,
} from '../history'

import type { FontDesign } from './design'

export type GlyphChanges = Map<number, Uint8ClampedArray>

export type History = AnyHistory<OsdFont>

export const startHistory: (font: OsdFont) => History = start

export type HistoryAction =
  { type: 'apply'; changes: GlyphChanges; design?: FontDesign } | { type: 'undo' | 'redo' }

export function applyChanges(font: OsdFont, changes: GlyphChanges): OsdFont {
  return { ...font, glyphs: font.glyphs.map((glyph, index) => changes.get(index) ?? glyph) }
}

export function historyReducer(history: History, action: HistoryAction): History {
  switch (action.type) {
    case 'apply':
      if (action.changes.size === 0) {
        return history
      }

      return pushState(history, {
        ...applyChanges(history.present, action.changes),
        design: { ...history.present.design, ...action.design },
      })
    case 'undo':
      return undo(history)
    case 'redo':
      return redo(history)
  }
}
