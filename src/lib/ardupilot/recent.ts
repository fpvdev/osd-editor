import { startHistory, type History } from '../history'
import { createRecent, type RecentItem, type Save } from '../recent'
import type { Params } from './params'

/** A parameter file with the changes made here. */
export interface Layout {
  name: string
  /** The text of the opened file. */
  source: string
  /** Created here, so there is no file with it. */
  isNew: boolean
  /** Each state has the values that differ from the source. */
  history: History<Params>
}

interface StoredLayout extends Omit<Layout, 'history'> {
  history?: History<Params>
  savedAt: number
}

export type SaveLayout = Save<Layout>

const recent = createRecent<Layout, StoredLayout, Omit<RecentItem, 'id'>>({
  database: 'osd-editor-layouts',
  storeName: 'recent-layouts',
  pack: async ({ name, source, isNew, history }) => ({
    name,
    source,
    isNew,
    ...(history.past.length + history.future.length > 0 && { history }),
  }),
  content: ({ source }) => new TextEncoder().encode(source).buffer,
  isEdited: ({ history }) => history !== undefined,
  toItem: ({ name, savedAt, isNew, history }) => ({
    name,
    savedAt,
    isWork: isNew || history !== undefined,
  }),
  isSame: (a, b) => a.history === b.history && a.name === b.name,
})

export const { createAutosave, list: listRecent, remove: removeRecent } = recent

export async function loadRecent(id: string): Promise<(Layout & { id: string }) | null> {
  const stored = await recent.load(id)
  if (!stored) return null
  const { name, source, isNew, history = startHistory<Params>(new Map()) } = stored
  return { id, name, source, isNew, history }
}
