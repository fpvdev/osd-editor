import { changesOnly, type ExportScope } from '../osd/exportScopes'

import type { Params } from './params'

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
