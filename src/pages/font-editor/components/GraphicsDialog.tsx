import { useMemo, useState } from 'react'

import { CheckField, EffectField } from '@/components/Fields'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useIconPack } from '@/hooks/useIconPack'
import { useLoadedFamily } from '@/hooks/useLoadedFamily'
import { useSteps } from '@/hooks/useSteps'
import { DEFAULT_COMPASS, type CompassStyle } from '@/lib/edit/compasses'
import { DEFAULT_CROSSHAIR, type CrosshairStyle } from '@/lib/edit/crosshairs'
import { pageColors, type Drawing, type FontDesign, type GraphicsDesign } from '@/lib/edit/design'
import { applyChanges, type GlyphChanges } from '@/lib/edit/history'
import { DEFAULT_HORIZON, type HorizonStyle } from '@/lib/edit/horizons'
import { DEFAULT_ICON_STYLE, type IconStyle } from '@/lib/edit/iconPacks'
import { isEmptyLogo, redrawLogo, type Logo } from '@/lib/edit/logo'
import { redrawIcons, redrawMarks } from '@/lib/edit/redrawGraphics'
import type { MarkStyles } from '@/lib/edit/template'
import { DEFAULT_TEXT_STYLE } from '@/lib/edit/text'
import { DEFAULT_TYPEFACE } from '@/lib/edit/typefaces'
import { pageCount, type OsdFont } from '@/lib/font/types'
import { osdPreviews } from '@/lib/osd/previews'
import type { Steps } from '@/lib/steps'
import { hasColorPages, type Firmware } from '@/lib/symbols'

import { useLoadedLogo } from '../hooks/useLoadedLogo'
import { usePreviewScreen } from '../hooks/usePreviewScreen'

import { CompassSelect } from './CompassSelect'
import { CrosshairSelect } from './CrosshairSelect'
import { HorizonSelect } from './HorizonSelect'
import { IconPackSelect } from './IconPackSelect'
import { LogoField } from './LogoField'
import { OsdPreview } from './OsdPreview'
import { PreviewColumns, PreviewDialogContent, PreviewFooter, PreviewHeader } from './PreviewDialog'
import type { StyleFieldProps } from './StyleSelect'

interface GraphicsDialogProps {
  font: OsdFont
  firmware: Firmware
  onApply: (changes: GlyphChanges, design: FontDesign) => void
  onClose: () => void
}

interface Section<Id> extends Drawing<Id> {
  isOn: boolean
  /** What the font has now, if it is known. */
  saved?: Drawing<Id>
}

const section = <Id,>(id: Id, saved?: Drawing<Id>): Section<Id> => ({
  ...(saved ?? { id, color: DEFAULT_TEXT_STYLE.colors[0] }),
  isOn: false,
  saved,
})

const shownId = <Id,>({ id, isOn, saved }: Section<Id>) => (isOn || saved ? id : null)

const drawingOf = <Id,>({ id, color, isOn, saved }: Section<Id>) => (isOn ? { id, color } : saved)

/** Connects a section to its field. Every choice turns the section on. */
function fieldProps<Id>(
  label: string,
  value: Section<Id>,
  onChange: (value: Section<Id>) => void,
): StyleFieldProps<Id> {
  return {
    title: (
      <CheckField
        checked={value.isOn}
        onChange={(isOn) => onChange({ ...value, ...(!isOn && value.saved), isOn })}
      >
        {label}
      </CheckField>
    ),
    value: shownId(value),
    color: value.color,
    onChange: (id) => onChange({ ...value, id, isOn: true }),
    onColorChange: (color) => onChange({ ...value, color, isOn: true }),
  }
}

type LogoDesign = Partial<Pick<GraphicsDesign, 'logo' | 'logoColor' | 'effect'>>

function hasNewLogo({ logo = '', logoColor, effect }: LogoDesign, saved: LogoDesign = {}) {
  if (isEmptyLogo(logo)) {
    return !isEmptyLogo(saved.logo ?? '')
  }

  return logo !== saved.logo || logoColor !== saved.logoColor || effect !== saved.effect
}

export function GraphicsDialog({ font, firmware, onApply, onClose }: GraphicsDialogProps) {
  const saved = font.design?.graphics
  const typeface = font.design?.text?.typeface ?? DEFAULT_TYPEFACE
  const [icons, setIcons] = useState<Section<IconStyle>>(section(DEFAULT_ICON_STYLE, saved?.icons))

  const [crosshair, setCrosshair] = useState<Section<CrosshairStyle>>(
    section(DEFAULT_CROSSHAIR, saved?.crosshair),
  )

  const [horizon, setHorizon] = useState<Section<HorizonStyle>>(
    section(DEFAULT_HORIZON, saved?.horizon),
  )
  const [compass, setCompass] = useState<Section<CompassStyle>>(
    section(DEFAULT_COMPASS, saved?.compass),
  )
  const [logo, setLogo] = useState<Logo>(saved?.logo ?? '')
  const [logoColor, setLogoColor] = useState(saved?.logoColor ?? DEFAULT_TEXT_STYLE.colors[0])
  const [effect, setEffect] = useState(saved?.effect ?? DEFAULT_TEXT_STYLE.effect)
  const { pack, failed } = useIconPack(icons.id)
  const { family, failed: typefaceFailed } = useLoadedFamily(typeface)

  const screens = osdPreviews(firmware).filter(({ id, hasLogo }) => id !== 'text' || hasLogo)
  const { screenId, setScreenId, logoScreen, leaveLogo } = usePreviewScreen(screens)
  const screen = screens.find(({ id }) => id === screenId) ?? screens[0]
  const isColored = hasColorPages(firmware, pageCount(font))

  const drawnLogo = useLoadedLogo(logo, typeface)
  const isLogoChanged = logoScreen !== undefined && hasNewLogo({ logo, logoColor, effect }, saved)
  const isChanged = icons.isOn || crosshair.isOn || horizon.isOn || compass.isOn || isLogoChanged

  const redraw = useMemo(() => {
    if (!pack || !family) {
      return null
    }

    const styleOf = (color: string) => ({
      ...DEFAULT_TEXT_STYLE,
      family,
      effect,
      colors: isColored ? pageColors(font).with(0, color) : [color],
    })

    const marks: [MarkStyles, Section<unknown>][] = [
      [{ crosshair: crosshair.id }, crosshair],
      [{ horizon: horizon.id }, horizon],
      [{ compass: compass.id }, compass],
    ]

    return function* (): Steps<GlyphChanges> {
      const changes = icons.isOn
        ? [...(yield* redrawIcons(font, firmware, pack, styleOf(icons.color)))]
        : []

      for (const [mark, { isOn, color }] of marks) {
        if (isOn) {
          changes.push(...(yield* redrawMarks(font, firmware, mark, styleOf(color))))
        }
      }

      if (isLogoChanged) {
        changes.push(...(yield* redrawLogo(font, firmware, drawnLogo.logo, styleOf(logoColor))))
      }

      return new Map(changes)
    }
  }, [
    font,
    firmware,
    pack,
    icons,
    crosshair,
    horizon,
    compass,
    drawnLogo,
    isLogoChanged,
    logoColor,
    family,
    effect,
    isColored,
  ])

  const { value: changes, isBusy, finish } = useSteps(redraw)
  const preview = useMemo(() => (changes ? applyChanges(font, changes) : font), [font, changes])

  const apply = () => {
    const finished = finish()

    if (!finished) {
      return
    }

    const graphics: GraphicsDesign = {
      icons: drawingOf(icons),
      crosshair: drawingOf(crosshair),
      horizon: drawingOf(horizon),
      compass: drawingOf(compass),
      logo,
      logoColor,
      effect,
    }

    onApply(finished, { graphics })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <PreviewDialogContent>
        <PreviewHeader
          title="Graphics"
          description="Redraw the icons, the marks and the logo. Words keep their typeface."
        />

        <PreviewColumns
          preview={<OsdPreview font={preview} firmware={firmware} preview={screen} isPlaying />}
          isUpdating={isBusy || (!redraw && !failed && !typefaceFailed)}
        >
          <IconPackSelect {...fieldProps('Redraw icons', icons, leaveLogo(setIcons))} />
          <CrosshairSelect
            {...fieldProps('Redraw crosshair', crosshair, leaveLogo(setCrosshair))}
          />
          <HorizonSelect {...fieldProps('Redraw horizon', horizon, leaveLogo(setHorizon))} />
          <CompassSelect {...fieldProps('Redraw compass', compass, leaveLogo(setCompass))} />
          {logoScreen && (
            <LogoField
              value={logo}
              color={logoColor}
              onEdit={() => setScreenId(logoScreen.id)}
              onChange={setLogo}
              onColorChange={setLogoColor}
            />
          )}
          <EffectField value={effect} onChange={setEffect} />
          {(failed || typefaceFailed) && (
            <p className="text-sm text-destructive">
              Could not load the {failed ? 'icons' : 'typeface'}. Try again.
            </p>
          )}
        </PreviewColumns>

        <PreviewFooter screens={screens} screen={screen} onScreenChange={setScreenId}>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!redraw || !isChanged} onClick={apply}>
            Apply
          </Button>
        </PreviewFooter>
      </PreviewDialogContent>
    </Dialog>
  )
}
