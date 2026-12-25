import { isOsdParam } from './file'
import type { Params } from './params'

export interface ExportScope {
  id: string
  label: string
  note: string
  /** Without it the whole file is written. */
  filter?: (name: string) => boolean
}

const changesOnly = (changes: Params): ExportScope => ({
  id: 'changes',
  label: 'Changes only',
  note: changes.size > 0 ? 'Only what you changed here.' : 'You have not changed anything yet.',
  filter: (name) => changes.has(name),
})

export const osdScopes = (changes: Params): ExportScope[] => [
  {
    id: 'osd',
    label: 'OSD only',
    note: 'The rest of the aircraft stays as it is.',
    filter: isOsdParam,
  },
  changesOnly(changes),
  { id: 'all', label: 'Whole file', note: 'Everything in the file, with your changes.' },
]

/** The defaults are known only when the parameters come from a flight controller. */
export function paramScopes(changes: Params, custom?: ReadonlySet<string>): ExportScope[] {
  const scopes: ExportScope[] = [
    { id: 'all', label: 'All', note: 'All parameters, with your changes.' },
    changesOnly(changes),
  ]

  if (custom) {
    scopes.push({
      id: 'custom',
      label: 'Not default',
      note: 'Only what is different from the defaults of the firmware.',
      filter: (name) => custom.has(name),
    })
  }

  return scopes
}
