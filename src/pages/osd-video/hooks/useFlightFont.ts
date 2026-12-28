import { useMemo } from 'react'

import { useAnalogFont } from '@/hooks/useAnalogFont'
import { useViewFont } from '@/hooks/useViewFont'
import { changeSymbols } from '@/lib/ardupilot/goggles'
import type { LoadedFont } from '@/lib/font/load'
import type { OsdModel } from '@/lib/osd/model'
import type { Values } from '@/lib/values'

import type { VideoEdits } from './useVideoEdits'

/** The font of the OSD and the parameters with its symbols. */
export function useFlightFont(
  model: OsdModel,
  { params, font, chooseFont }: VideoEdits,
  isAnalog: boolean,
) {
  const { analogFonts } = model
  const symbols = model.symbolSet(params)
  const viewFont = useViewFont(symbols, model.firmware, font)
  const fontSymbols = viewFont.firmware ?? symbols

  // ArduPilot can send other symbols than it did in the flight.
  const values: Values = useMemo(
    () =>
      model.firmware === 'ardupilot'
        ? new Map([...params, ...changeSymbols(params, fontSymbols)])
        : params,
    [model.firmware, params, fontSymbols],
  )

  const analogFont = useAnalogFont(analogFonts.selected(values), analogFonts.load, model.firmware)

  return {
    font: isAnalog ? analogFont.font : viewFont.font,
    viewFont,
    values,
    choose: (next: LoadedFont | null) => {
      if (!next?.recent || next.recent.id !== viewFont.recentId) {
        chooseFont(next)
      }
    },
  }
}
