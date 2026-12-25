import { useMemo, useState } from 'react'
import { CompassSelect } from '@/components/compass-select'
import { CrosshairSelect } from '@/components/crosshair-select'
import { CheckField, ColorField, EffectField } from '@/components/fields'
import { HorizonSelect } from '@/components/horizon-select'
import { IconPackSelect } from '@/components/icon-pack-select'
import { LogoField } from '@/components/logo-field'
import { OsdPreview } from '@/components/osd-preview'
import {
  PreviewColumns,
  PreviewDialogContent,
  PreviewFooter,
  PreviewHeader,
} from '@/components/preview-dialog'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useIconPack } from '@/hooks/use-icon-pack'
import { useLoadedFamily } from '@/hooks/use-loaded-family'
import { useLoadedLogo } from '@/hooks/use-loaded-logo'
import { usePreviewScreen } from '@/hooks/use-preview-screen'
import { useSteps } from '@/hooks/use-steps'
import type { CompassId } from '@/lib/edit/compasses'
import type { CrosshairId } from '@/lib/edit/crosshairs'
import type { Drawing, FontDesign, GraphicsDesign } from '@/lib/edit/design'
import { applyChanges, type GlyphChanges } from '@/lib/edit/history'
import type { HorizonId } from '@/lib/edit/horizons'
import type { IconPackId } from '@/lib/edit/icon-packs'
import { isEmptyLogo, redrawLogo, type Logo } from '@/lib/edit/logo'
import { redrawIcons, redrawMarks } from '@/lib/edit/redraw-graphics'
import type { MarkStyles } from '@/lib/edit/template'
import { DEFAULT_TEXT_STYLE } from '@/lib/edit/text'
import { DEFAULT_TYPEFACE } from '@/lib/edit/typefaces'
import { pageCount, type OsdFont } from '@/lib/font/types'
import { osdScreens } from '@/lib/osd'
import type { Steps } from '@/lib/steps'
import { hasColorPages, type Firmware } from '@/lib/symbols'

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

interface SectionTitleProps<Id> {
  label: string
  value: Section<Id>
  onChange: (value: Section<Id>) => void
}

function SectionTitle<Id>({ label, value, onChange }: SectionTitleProps<Id>) {
  return (
    <div className="-my-1 flex items-center justify-between gap-2">
      <CheckField
        checked={value.isOn}
        onChange={(isOn) => onChange({ ...value, ...(!isOn && value.saved), isOn })}
      >
        {label}
      </CheckField>
      <ColorField
        isSmall
        label="Color"
        value={value.color}
        onChange={(color) => onChange({ ...value, color, isOn: true })}
      />
    </div>
  )
}

export function GraphicsDialog({ font, firmware, onApply, onClose }: GraphicsDialogProps) {
  const saved = font.design?.graphics
  const typeface = font.design?.text?.typeface ?? DEFAULT_TYPEFACE
  const [icons, setIcons] = useState<Section<IconPackId>>(section('outline', saved?.icons))
  const [crosshair, setCrosshair] = useState<Section<CrosshairId>>(
    section('diagonal', saved?.crosshair),
  )
  const [horizon, setHorizon] = useState<Section<HorizonId>>(section('dashes', saved?.horizon))
  const [compass, setCompass] = useState<Section<CompassId>>(section('ticks', saved?.compass))
  const [logo, setLogo] = useState<Logo>(saved?.logo ?? '')
  const [logoColor, setLogoColor] = useState(saved?.logoColor ?? DEFAULT_TEXT_STYLE.colors[0])
  const [effect, setEffect] = useState(saved?.effect ?? DEFAULT_TEXT_STYLE.effect)
  const { pack, failed } = useIconPack(icons.id)
  const { family, failed: typefaceFailed } = useLoadedFamily(typeface)

  const screens = osdScreens(firmware).filter(({ id, hasLogo }) => id !== 'text' || hasLogo)
  const { screenId, setScreenId, logoScreen, leaveLogo } = usePreviewScreen(screens)
  const screen = screens.find(({ id }) => id === screenId) ?? screens[0]
  const isColored = hasColorPages(firmware, pageCount(font))

  const drawnLogo = useLoadedLogo(logo, typeface)
  const isLogoChanged =
    logoScreen !== undefined &&
    (isEmptyLogo(logo)
      ? !isEmptyLogo(saved?.logo ?? '')
      : logo !== saved?.logo || logoColor !== saved.logoColor || effect !== saved.effect)
  const isChanged = icons.isOn || crosshair.isOn || horizon.isOn || compass.isOn || isLogoChanged

  const redraw = useMemo(() => {
    if (!pack || !family) return null
    const styleOf = (color: string) => ({
      ...DEFAULT_TEXT_STYLE,
      family,
      effect,
      colors: isColored ? DEFAULT_TEXT_STYLE.colors.with(0, color) : [color],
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
        if (isOn) changes.push(...(yield* redrawMarks(font, firmware, mark, styleOf(color))))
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
    if (!finished) return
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
          preview={<OsdPreview font={preview} firmware={firmware} screen={screen} isPlaying />}
          isUpdating={isBusy || (!redraw && !failed && !typefaceFailed)}
        >
          <IconPackSelect
            title={
              <SectionTitle label="Redraw icons" value={icons} onChange={leaveLogo(setIcons)} />
            }
            value={shownId(icons)}
            onChange={leaveLogo((id) => setIcons({ ...icons, id, isOn: true }))}
          />
          <CrosshairSelect
            title={
              <SectionTitle
                label="Redraw crosshair"
                value={crosshair}
                onChange={leaveLogo(setCrosshair)}
              />
            }
            value={shownId(crosshair)}
            onChange={leaveLogo((id) => setCrosshair({ ...crosshair, id, isOn: true }))}
          />
          <HorizonSelect
            title={
              <SectionTitle
                label="Redraw horizon"
                value={horizon}
                onChange={leaveLogo(setHorizon)}
              />
            }
            value={shownId(horizon)}
            onChange={leaveLogo((id) => setHorizon({ ...horizon, id, isOn: true }))}
          />
          <CompassSelect
            title={
              <SectionTitle
                label="Redraw compass"
                value={compass}
                onChange={leaveLogo(setCompass)}
              />
            }
            value={shownId(compass)}
            onChange={leaveLogo((id) => setCompass({ ...compass, id, isOn: true }))}
          />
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
