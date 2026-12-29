import { useCallback, useMemo } from 'react'

import type { FlightLog } from '@/lib/log/flightLog'
import type { LogSpan } from '@/lib/log/flightPath'
import { FALLBACK_DISPLAY } from '@/lib/osd/goggles'
import type { OsdModel } from '@/lib/osd/model'
import type { Values } from '@/lib/values'
import { createOverlays } from '@/lib/video/customElements'
import type { OsdScreen } from '@/lib/video/layer'

import type { OsdOptions } from './useOsdOptions'

const AS_IN_FLIGHT = 'flight'

interface LogScreensOptions {
  flight: FlightLog
  model: OsdModel
  /** The text of the opened layout. */
  source: string
  values: Values
  goggles: string
  options: OsdOptions
  /** Null for the same screens as in the flight. */
  screen: string | null
  onChoose: (screen: string | null) => void
}

/** Which screen of the OSD is shown, and how it is drawn from the log. */
export function useLogScreens(props: LogScreensOptions) {
  const { flight, model, source, values, goggles, options, screen: picked, onChoose } = props
  const { isSmooth, altitudeLimit } = options
  const enabled = model.screens.filter(({ id }) => model.isScreenOn(values, id))
  // Another layout can have no such screen.
  const chosen = enabled.find(({ id }) => String(id) === picked)?.id
  const screenInFlight = useMemo(() => flight.followScreens(values), [flight, values])

  const screenAt = useCallback(
    (time: number) => chosen ?? screenInFlight(time),
    [screenInFlight, chosen],
  )

  /** Null when the goggles do not support the grid of the screen. */
  const supportedDisplay = useCallback(
    (screen: number) => model.displayOf(goggles, values, screen, 'standard'),
    [model, goggles, values],
  )

  const createScreen = useCallback(
    (screen: number, shown: Values, span: LogSpan): OsdScreen => {
      const display = supportedDisplay(screen) ?? FALLBACK_DISPLAY
      const scene = flight.createScene({
        source,
        values: shown,
        screen,
        display,
        isSmooth,
        altitudeLimit,
      })

      const speedUnit = model.speedUnit(shown)
      const overlays = createOverlays(shown, display, { flight, span, speedUnit })

      return { display, scene, overlays }
    },
    [model, supportedDisplay, flight, source, isSmooth, altitudeLimit],
  )

  return {
    choices: [
      { id: AS_IN_FLIGHT, label: 'Screens as in flight' },
      ...enabled.map(({ id, label }) => ({ id: String(id), label })),
    ],
    hasSeveral: enabled.length > 1,
    chosen: chosen === undefined ? AS_IN_FLIGHT : String(chosen),
    choose: (id: string) => onChoose(id === AS_IN_FLIGHT ? null : id),
    screenAt,
    supportedDisplay,
    createScreen,
  }
}

export type LogScreens = ReturnType<typeof useLogScreens>
