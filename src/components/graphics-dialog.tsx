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
  onApply: (changes: GlyphChanges) => void
  onClose: () => void
}

interface Section<Id> {
  id: Id
  isOn: boolean
  color: string
}

const section = <Id,>(id: Id): Section<Id> => ({
  id,
  isOn: false,
  color: DEFAULT_TEXT_STYLE.colors[0],
})

interface SectionTitleProps<Id> {
  label: string
  value: Section<Id>
  onChange: (value: Section<Id>) => void
}

function SectionTitle<Id>({ label, value, onChange }: SectionTitleProps<Id>) {
  return (
    <div className="-my-1 flex items-center justify-between gap-2">
      <CheckField checked={value.isOn} onChange={(isOn) => onChange({ ...value, isOn })}>
        {label}
      </CheckField>
      <ColorField
        label="Color"
        value={value.color}
        onChange={(color) => onChange({ ...value, color, isOn: true })}
      />
    </div>
  )
}

export function GraphicsDialog({ font, firmware, onApply, onClose }: GraphicsDialogProps) {
  const [icons, setIcons] = useState<Section<IconPackId>>(section('outline'))
  const [crosshair, setCrosshair] = useState<Section<CrosshairId>>(section('diagonal'))
  const [horizon, setHorizon] = useState<Section<HorizonId>>(section('dashes'))
  const [compass, setCompass] = useState<Section<CompassId>>(section('ticks'))
  const [logo, setLogo] = useState<Logo>('')
  const [logoColor, setLogoColor] = useState(DEFAULT_TEXT_STYLE.colors[0])
  const [effect, setEffect] = useState(DEFAULT_TEXT_STYLE.effect)
  const { pack, failed } = useIconPack(icons.id)
  const { family, failed: typefaceFailed } = useLoadedFamily(DEFAULT_TYPEFACE)

  const screens = osdScreens(firmware).filter(({ id, hasLogo }) => id !== 'text' || hasLogo)
  const { screenId, setScreenId, logoScreen, leaveLogo } = usePreviewScreen(screens)
  const screen = screens.find(({ id }) => id === screenId) ?? screens[0]
  const isColored = hasColorPages(firmware, pageCount(font))

  const drawnLogo = useLoadedLogo(logo, DEFAULT_TYPEFACE)
  const isChanged =
    icons.isOn || crosshair.isOn || horizon.isOn || compass.isOn || !isEmptyLogo(logo)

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
      if (!isEmptyLogo(drawnLogo.logo)) {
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
    logoColor,
    family,
    effect,
    isColored,
  ])
  const { value: changes, isBusy, finish } = useSteps(redraw)
  const preview = useMemo(() => (changes ? applyChanges(font, changes) : font), [font, changes])

  const apply = () => {
    const finished = finish()
    if (finished) onApply(finished)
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
            value={icons.isOn ? icons.id : null}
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
            value={crosshair.isOn ? crosshair.id : null}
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
            value={horizon.isOn ? horizon.id : null}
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
            value={compass.isOn ? compass.id : null}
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
            <p className="text-sm text-destructive">Could not load the icons. Try again.</p>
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
