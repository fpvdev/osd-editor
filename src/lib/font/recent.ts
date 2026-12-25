import { startHistory, type History } from '../edit/history'
import { createRecent, type RecentItem, type Save } from '../recent'
import { guessFirmware, type Firmware } from '../symbols'

import type { LoadedFont } from './load'
import { packHistory, unpackHistory, type PackedHistory } from './pack'

/** Everything about an opened font that is kept in the browser. */
export interface FontDocument {
  name: string
  firmware: Firmware
  history: History
}

interface StoredFont extends PackedHistory {
  name: string
  firmware: Firmware
  savedAt: number
}

export interface RecentFont extends RecentItem, Pick<StoredFont, 'firmware' | 'tileWidth'> {}

export type SaveFont = Save<FontDocument>

const recent = createRecent<FontDocument, StoredFont, Omit<RecentFont, 'id'>>({
  database: 'osd-editor',
  storeName: 'recent-fonts',
  pack: async ({ name, firmware, history }) => ({
    ...(await packHistory(history)),
    name,
    firmware,
  }),
  content: ({ data }) => data,
  isEdited: ({ steps }) => steps !== undefined,
  toItem: ({ name, firmware, tileWidth, savedAt, format, steps }) => ({
    name,
    firmware,
    tileWidth,
    savedAt,
    isWork: format === 'new' || steps !== undefined,
  }),
  isSame: (a, b) => a.history === b.history && a.firmware === b.firmware && a.name === b.name,
})

export const { createAutosave, list: listRecent, remove: removeRecent } = recent

/** Returns the id of the font, or null when the browser cannot store it. */
export async function addRecent({ name, font, firmware, recent: stored }: LoadedFont) {
  if (stored) {
    return stored.id
  }

  return recent.add({
    name,
    firmware: firmware ?? guessFirmware(name, font),
    history: startHistory(font),
  })
}

export async function loadRecent(id: string): Promise<LoadedFont | null> {
  const stored = await recent.load(id)

  if (!stored) {
    return null
  }

  const { name, firmware } = stored
  const history = await unpackHistory(stored)

  return { name, firmware, font: history.present, recent: { id, history } }
}
