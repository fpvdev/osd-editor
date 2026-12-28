import { useState } from 'react'

import { useStoredChoice } from '@/hooks/useStoredChoice'
import type { GogglesOptions } from '@/lib/osd/model'
import type { Firmware } from '@/lib/symbols'
import type { Changes, Values } from '@/lib/values'

/** Used when the values do not tell for which goggles they are. */
const HD_GOGGLES = 'dji'
const ANALOG_GOGGLES = 'pal'

/** A layout is for HD goggles or for analog video, so both choices are kept. */
function useStoredGoggles({ options, isAnalog }: GogglesOptions) {
  const hdOptions = options.filter(({ id }) => !isAnalog(id))
  const analogOptions = options.filter(({ id }) => isAnalog(id))
  const [hd, setHd] = useStoredChoice('goggles', hdOptions, HD_GOGGLES)
  const [analog, setAnalog] = useStoredChoice('video', analogOptions, ANALOG_GOGGLES)

  return { hd, analog, store: (id: string) => (isAnalog(id) ? setAnalog(id) : setHd(id)) }
}

/** The goggles for a new layout. */
export function useNewGoggles(firmware: Firmware, goggles: GogglesOptions, initial: string) {
  const { hd, store } = useStoredGoggles(goggles)
  const options = goggles.options.filter(({ id }) => !goggles.hiddenForNew.includes(id))
  const isKept = options.some(({ id }) => id === hd)

  const [chosen, setChosen] = useStoredChoice(
    firmware === 'ardupilot' ? 'new-goggles' : `new-goggles-${firmware}`,
    options,
    isKept ? hd : initial,
  )

  const choose = (id: string) => {
    setChosen(id)

    if (isKept) {
      store(id)
    }
  }

  return { options, chosen, choose }
}

/** The goggles that show the layout. They change together with its output. */
export function useLayoutGoggles(
  goggles: GogglesOptions,
  values: Values,
  apply: (changes: Changes) => void,
) {
  const { hd, analog, store } = useStoredGoggles(goggles)
  const isLayoutAnalog = goggles.isAnalogLayout(values)
  const [previous, setPrevious] = useState(isLayoutAnalog)
  const [isShownAnalog, setIsShownAnalog] = useState(isLayoutAnalog)
  const inValues = goggles.chosen(values)

  if (previous !== isLayoutAnalog) {
    setPrevious(isLayoutAnalog)
    setIsShownAnalog(isLayoutAnalog)
  }

  if (inValues !== null) {
    return [inValues, (id: string) => apply(goggles.choose(id))] as const
  }

  const choose = (id: string) => {
    setIsShownAnalog(goggles.isAnalog(id))
    store(id)
  }

  return [isShownAnalog ? analog : hd, choose] as const
}
