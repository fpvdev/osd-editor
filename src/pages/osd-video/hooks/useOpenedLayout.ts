import { useMemo, useState } from 'react'

import type { OsdModel } from '@/lib/osd/model'
import type { ParamFile } from '@/lib/paramFiles'
import { isSameValues, type Values } from '@/lib/values'
import { customSettings, withoutCustom } from '@/lib/video/customElements'

import { layoutChanges, type VideoEdits } from './useVideoEdits'

/** All that is saved of a layout. */
export interface LayoutContent {
  source: string
  custom: Values
}

/** Tells whether the current layout has something that is not saved. */
export interface SavedLayout {
  /** Its place in the recent list. */
  id: string | null
  name: string
  /** Null when it is neither in the list nor in the log. */
  content: LayoutContent | null
}

const isSameContent = (a: LayoutContent, b: LayoutContent) =>
  a.source === b.source && isSameValues(a.custom, b.custom)

/** Null when everything is saved. */
export function unsavedNote(saved: SavedLayout, content: LayoutContent) {
  if (saved.content && isSameContent(saved.content, content)) {
    return null
  }

  return saved.id ? 'The changes of the layout are not saved' : 'The layout is not saved'
}

const contentOf = (model: OsdModel, source: string, changes: Values): LayoutContent => ({
  source: model.format.write(source, withoutCustom(changes), model.isOsdSetting),
  custom: customSettings(changes),
})

/** Opens and saves layouts. An undo can bring back each of them, so all are remembered. */
export function useOpenedLayout(first: ParamFile, model: OsdModel, edits: VideoEdits) {
  const { layout, changes, openLayout } = edits

  const content = useMemo(
    () => contentOf(model, layout.source, changes),
    [model, layout.source, changes],
  )

  const [savedLayouts, setSavedLayouts] = useState<ReadonlyMap<ParamFile, SavedLayout>>(
    () => new Map([[layout, { id: null, name: layout.name, content }]]),
  )

  const remember = (file: ParamFile, saved: SavedLayout) =>
    setSavedLayouts((current) => new Map([...current, [file, saved]]))

  /** Without a file opens the first layout again. */
  const open = (file: ParamFile | null, recentId: string | null) => {
    // The first one can have been saved with changes, so it is opened as a new one.
    const next = file ?? { ...first }
    const nextContent = contentOf(model, next.source, layoutChanges(next))
    const isKept = file === null || recentId !== null
    const saved = { id: recentId, name: next.name, content: isKept ? nextContent : null }

    if (next.source === layout.source && isSameContent(nextContent, content)) {
      remember(layout, saved)
    } else {
      remember(next, saved)
      openLayout(next)
    }
  }

  /** The replaced layout is not in the recent list anymore. */
  const save = (saved: SavedLayout, replacedId: string | null) =>
    setSavedLayouts(
      (current) =>
        new Map(
          [...current].map(([file, old]) => {
            const isReplaced = replacedId !== null && old.id === replacedId

            return [file, file === layout || isReplaced ? saved : old]
          }),
        ),
    )

  return { content, saved: savedLayouts.get(layout)!, open, save }
}
