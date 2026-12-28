import { useCallback, useMemo, useState } from 'react'

import type { FlightLog } from '@/lib/ardupilot/log/flightLog'
import { createLogScene } from '@/lib/ardupilot/log/scene'
import { followScreens } from '@/lib/ardupilot/log/screens'
import { FALLBACK_DISPLAY } from '@/lib/osd/goggles'
import type { OsdModel } from '@/lib/osd/model'
import type { Values } from '@/lib/values'
import type { OsdScreen } from '@/lib/video/layer'

import type { OsdOptions } from './useOsdOptions'

const AS_IN_FLIGHT = 'flight'

interface LogScreensOptions {
  flight: FlightLog
  model: OsdModel
  values: Values
  goggles: string
  options: OsdOptions
}

/** Which screen of the OSD is shown, and how it is drawn from the log. */
export function useLogScreens(props: LogScreensOptions) {
  const { flight, model, values, goggles, options } = props
  const { isSmooth, altitudeLimit } = options
  const [chosen, setChosen] = useState(AS_IN_FLIGHT)
  const isFollowing = chosen === AS_IN_FLIGHT
  const screenInFlight = useMemo(() => followScreens(flight, values), [flight, values])

  const screenAt = useCallback(
    (time: number) => (isFollowing ? screenInFlight(time) : Number(chosen)),
    [isFollowing, screenInFlight, chosen],
  )

  /** Null when the goggles do not support the grid of the screen. */
  const supportedDisplay = useCallback(
    (screen: number) => model.displayOf(goggles, values, screen, 'standard'),
    [model, goggles, values],
  )

  const createScreen = useCallback(
    (screen: number, params: Values): OsdScreen => {
      const display = supportedDisplay(screen) ?? FALLBACK_DISPLAY
      const scene = createLogScene({
        log: flight,
        params,
        screen,
        display,
        isSmooth,
        altitudeLimit,
      })

      return { display, scene }
    },
    [supportedDisplay, flight, isSmooth, altitudeLimit],
  )

  const enabled = model.screens.filter(({ id }) => model.isScreenOn(values, id))

  return {
    choices: [
      { id: AS_IN_FLIGHT, label: 'Screens as in flight' },
      ...enabled.map(({ id, label }) => ({ id: String(id), label })),
    ],
    hasSeveral: enabled.length > 1,
    chosen,
    choose: setChosen,
    screenAt,
    supportedDisplay,
    createScreen,
  }
}

export type LogScreens = ReturnType<typeof useLogScreens>
