import type { Values } from '../values'

export interface ExportScope {
  id: string
  label: string
  note: string
  /** Without it the whole file is written. */
  filter?: (name: string) => boolean
}

export const changesOnly = (changes: Values): ExportScope => ({
  id: 'changes',
  label: 'Changes only',
  note: changes.size > 0 ? 'Only what you changed here.' : 'You have not changed anything yet.',
  filter: (name) => changes.has(name),
})

export const layoutScopes = (
  changes: Values,
  isOsdSetting: (name: string) => boolean,
): ExportScope[] => [
  {
    id: 'osd',
    label: 'OSD only',
    note: 'The rest of the aircraft stays as it is.',
    filter: isOsdSetting,
  },
  changesOnly(changes),
  { id: 'all', label: 'Whole file', note: 'Everything in the file, with your changes.' },
]
