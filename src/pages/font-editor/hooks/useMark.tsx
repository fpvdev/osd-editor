import { useCallback, useMemo, useState } from 'react'

import { useLoadedFamily } from '@/hooks/useLoadedFamily'
import { DEFAULT_COMPASS } from '@/lib/edit/compasses'
import { DEFAULT_CROSSHAIR } from '@/lib/edit/crosshairs'
import { pageColors, type FontDesign } from '@/lib/edit/design'
import { DEFAULT_HORIZON } from '@/lib/edit/horizons'
import { redrawMarks, type MarkSet } from '@/lib/edit/redrawGraphics'
import type { MarkStyles } from '@/lib/edit/template'
import { DEFAULT_TEXT_STYLE } from '@/lib/edit/text'
import { DEFAULT_TYPEFACE } from '@/lib/edit/typefaces'
import { GLYPHS_PER_PAGE, pageCount, type OsdFont } from '@/lib/font/types'
import { finishSteps } from '@/lib/steps'
import { hasColorPages, type Firmware } from '@/lib/symbols'

import { CompassSelect } from '../components/CompassSelect'
import { CrosshairSelect } from '../components/CrosshairSelect'
import { HorizonSelect } from '../components/HorizonSelect'

const DEFAULTS = {
  crosshair: DEFAULT_CROSSHAIR,
  horizon: DEFAULT_HORIZON,
  compass: DEFAULT_COMPASS,
}

/** Keeps the chosen style of the crosshair, horizon or compass and draws it. */
export function useMark(font: OsdFont, firmware: Firmware, index: number, marks: MarkSet | null) {
  const graphics = font.design?.graphics
  const part = marks?.part ?? 'crosshair'
  const saved = graphics?.[part]
  const hasPages = hasColorPages(firmware, pageCount(font))
  const page = hasPages ? Math.floor(index / GLYPHS_PER_PAGE) : 0

  const [style, setStyle] = useState<MarkStyles>(saved ? { [part]: saved.id } : {})

  const [color, setColor] = useState(
    page > 0 ? pageColors(font)[page] : (saved?.color ?? DEFAULT_TEXT_STYLE.colors[0]),
  )

  const [effect, setEffect] = useState(graphics?.effect ?? DEFAULT_TEXT_STYLE.effect)
  const [isChosen, setIsChosen] = useState(false)
  const { family } = useLoadedFamily(font.design?.text?.typeface ?? DEFAULT_TYPEFACE)

  const colors = useMemo(
    () => (hasPages ? pageColors(font).with(page, color) : [color]),
    [font, hasPages, page, color],
  )

  const redraw = useCallback(
    (includes: (index: number) => boolean) => {
      const textStyle = { ...DEFAULT_TEXT_STYLE, family: family ?? '', effect, colors }

      return finishSteps(redrawMarks(font, firmware, style, textStyle, { includes }))
    },
    [font, firmware, style, family, effect, colors],
  )

  const choose = (next: MarkStyles) => {
    setStyle(next)
    setIsChosen(true)
  }

  const fieldProps = {
    color,
    onColorChange: (next: string) => {
      setColor(next)

      if (!style[part]) {
        setStyle({ [part]: DEFAULTS[part] })
      }

      setIsChosen(true)
    },
  }

  const fields = {
    crosshair: (
      <CrosshairSelect
        {...fieldProps}
        value={style.crosshair ?? null}
        onChange={(crosshair) => choose({ crosshair })}
      />
    ),
    horizon: (
      <HorizonSelect
        {...fieldProps}
        value={style.horizon ?? null}
        onChange={(horizon) => choose({ horizon })}
      />
    ),
    compass: (
      <CompassSelect
        {...fieldProps}
        value={style.compass ?? null}
        onChange={(compass) => choose({ compass })}
      />
    ),
  }

  const design: FontDesign = {
    graphics: {
      ...graphics,
      effect: graphics?.effect ?? effect,
      [part]: { id: style[part], color: colors[0] },
    },
  }

  return {
    field: fields[part],
    effect,
    setEffect,
    design,
    /** Missing until a style is chosen. */
    redraw: marks && family && isChosen ? redraw : null,
  }
}
