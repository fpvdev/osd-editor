import { useState } from 'react'

import {
  ALL_GOGGLES,
  ANALOG_GOGGLES,
  GOGGLES,
  hasOutput,
  isAnalog,
  OUTPUT,
  type GogglesId,
} from '@/lib/ardupilot/goggles'
import type { Params } from '@/lib/ardupilot/params'

import { useStoredChoice } from './useStoredChoice'

/** A layout is for HD goggles or for analog video, so both choices are kept. */
function useStoredGoggles() {
  const [hd, setHd] = useStoredChoice('goggles', GOGGLES, 'dji')
  const [analog, setAnalog] = useStoredChoice('video', ANALOG_GOGGLES, 'pal')

  const store = (id: GogglesId) => {
    if (isAnalog(id)) {
      setAnalog(id)
    } else {
      setHd(id)
    }
  }

  return { hd, analog, store }
}

/** The goggles for a new layout. */
export function useNewGoggles() {
  const { hd, store } = useStoredGoggles()
  const [goggles, setGoggles] = useStoredChoice('new-goggles', ALL_GOGGLES, hd)

  const choose = (id: GogglesId) => {
    setGoggles(id)
    store(id)
  }

  return [goggles, choose] as const
}

/** The goggles that show the layout. They change together with its output. */
export function useLayoutGoggles(params: Params) {
  const { hd, analog, store } = useStoredGoggles()
  const isLayoutAnalog = hasOutput(params, OUTPUT.analog)
  const [previous, setPrevious] = useState(isLayoutAnalog)
  const [isShownAnalog, setIsShownAnalog] = useState(isLayoutAnalog)

  if (previous !== isLayoutAnalog) {
    setPrevious(isLayoutAnalog)
    setIsShownAnalog(isLayoutAnalog)
  }

  const choose = (id: GogglesId) => {
    setIsShownAnalog(isAnalog(id))
    store(id)
  }

  return [isShownAnalog ? analog : hd, choose] as const
}
