import { useState } from 'react'

import type { ParamChange } from '@/lib/ardupilot/device'

/** Which changes are selected. All of them are, except those that are off by default. */
export function useParamChoice(changes: ParamChange[], isOffByDefault: (name: string) => boolean) {
  const [chosen, setChosen] = useState<ReadonlyMap<string, boolean>>(new Map())
  const isChosen = (name: string) => chosen.get(name) ?? !isOffByDefault(name)

  return {
    changes,
    isChosen,
    choose: (names: string[], isOn: boolean) =>
      setChosen(new Map([...chosen, ...names.map((name) => [name, isOn] as const)])),
    picked: changes.filter(({ name }) => isChosen(name)),
    /** How many are still off because of the default. */
    skipped: changes.filter(({ name }) => isOffByDefault(name) && !isChosen(name)).length,
  }
}

export type ParamChoice = ReturnType<typeof useParamChoice>
