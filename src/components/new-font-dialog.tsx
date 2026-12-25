import { useCallback, useMemo, useState } from 'react'
import { CompassSelect } from '@/components/compass-select'
import { CrosshairSelect } from '@/components/crosshair-select'
import { ColorField } from '@/components/fields'
import { FirmwareSelect } from '@/components/firmware-select'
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
import { TypefaceSelect } from '@/components/typeface-select'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useIconPack } from '@/hooks/use-icon-pack'
import { useLoadedFamily } from '@/hooks/use-loaded-family'
import { useLoadedLogo } from '@/hooks/use-loaded-logo'
import { usePreviewScreen } from '@/hooks/use-preview-screen'
import { useSteps } from '@/hooks/use-steps'
import { createFont } from '@/lib/edit/create'
import type { CompassId } from '@/lib/edit/compasses'
import type { CrosshairId } from '@/lib/edit/crosshairs'
import type { FontDesign } from '@/lib/edit/design'
import { applyChanges } from '@/lib/edit/history'
import type { HorizonId } from '@/lib/edit/horizons'
import type { IconPackId } from '@/lib/edit/icon-packs'
import { redrawLogo, type Logo } from '@/lib/edit/logo'
import { redrawMarks } from '@/lib/edit/redraw-graphics'
import type { MarkStyles } from '@/lib/edit/template'
import { DEFAULT_TEXT_STYLE, TEXT_GROUPS } from '@/lib/edit/text'
import { DEFAULT_TYPEFACE } from '@/lib/edit/typefaces'
import type { LoadedFont } from '@/lib/font/load'
import { FHD_TILE, pageCount, type OsdFont } from '@/lib/font/types'
import { osdScreens } from '@/lib/osd'
import type { Screen } from '@/lib/osd/screen'
import { finishSteps, type Steps } from '@/lib/steps'
import { hasColorPages, type Firmware } from '@/lib/symbols'

const findScreen = (screens: Screen[], screenId: string) =>
  screens.find(({ id }) => id === screenId) ?? screens[0]

const DEFAULT_COLOR = DEFAULT_TEXT_STYLE.colors[0]

const DEFAULT_COLORS = {
  icons: DEFAULT_COLOR,
  crosshair: DEFAULT_COLOR,
  horizon: DEFAULT_COLOR,
  compass: DEFAULT_COLOR,
  logo: DEFAULT_COLOR,
}

interface ColorTitleProps {
  label: string
  color: string
  onChange: (color: string) => void
}

function ColorTitle({ label, color, onChange }: ColorTitleProps) {
  return (
    <div className="-my-1 flex items-center justify-between gap-2">
      <span className="text-sm font-medium">{label}</span>
      <ColorField isSmall label="Color" value={color} onChange={onChange} />
    </div>
  )
}

interface Draft {
  font: OsdFont
  firmware: Firmware
  family: string
}

interface NewFontDialogProps {
  onCreate: (font: LoadedFont) => void
  onClose: () => void
}

export function NewFontDialog({ onCreate, onClose }: NewFontDialogProps) {
  const [firmware, setFirmware] = useState<Firmware>('betaflight')
  const [typeface, setTypeface] = useState(DEFAULT_TYPEFACE)
  const [packId, setPackId] = useState<IconPackId>('outline')
  const [crosshair, setCrosshair] = useState<CrosshairId>('diagonal')
  const [horizon, setHorizon] = useState<HorizonId>('dashes')
  const [compass, setCompass] = useState<CompassId>('ticks')
  const [logo, setLogo] = useState<Logo>('YOUR LOGO')
  const [colors, setColors] = useState(DEFAULT_COLORS)
  const { family, isReady, failed: typefaceFailed } = useLoadedFamily(typeface)
  const drawnLogo = useLoadedLogo(logo, typeface)
  const { pack, failed: iconsFailed } = useIconPack(packId)

  const screens = osdScreens(firmware)
  const { screenId, setScreenId, logoScreen, leaveLogo } = usePreviewScreen(screens)

  const createBase = useMemo(
    () =>
      family && pack
        ? function* (): Steps<Draft> {
            const style = { ...DEFAULT_TEXT_STYLE, family }
            return {
              font: yield* createFont(firmware, FHD_TILE, style, pack, colors.icons),
              firmware,
              family,
            }
          }
        : null,
    [firmware, family, pack, colors.icons],
  )
  const decorate = useCallback(
    function* ({ font, firmware, family }: Draft): Steps<Draft> {
      const isColored = hasColorPages(firmware, pageCount(font))
      const styleOf = (color: string) => ({
        ...DEFAULT_TEXT_STYLE,
        family,
        colors: isColored ? DEFAULT_TEXT_STYLE.colors.with(0, color) : [color],
      })
      const marks: [MarkStyles, string][] = [
        [{ crosshair }, colors.crosshair],
        [{ horizon }, colors.horizon],
        [{ compass }, colors.compass],
      ]
      const changes = [...(yield* redrawLogo(font, firmware, drawnLogo.logo, styleOf(colors.logo)))]
      for (const [mark, color] of marks) {
        const options = { redrawsLetters: true }
        changes.push(...(yield* redrawMarks(font, firmware, mark, styleOf(color), options)))
      }
      return { font: applyChanges(font, new Map(changes)), firmware, family }
    },
    [crosshair, horizon, compass, drawnLogo, colors],
  )
  const { value: base, isBusy: isBaseBusy, finish: finishBase } = useSteps(createBase)
  const decorateBase = useMemo(() => base && (() => decorate(base)), [base, decorate])
  const { value: draft, isBusy: isDraftBusy } = useSteps(decorateBase)
  const isLoading = (!isReady && !typefaceFailed) || (!pack && !iconsFailed)
  const shownScreens = osdScreens(draft?.firmware ?? firmware)

  const colorTitle = (label: string, part: keyof typeof colors) => (
    <ColorTitle
      label={label}
      color={colors[part]}
      onChange={leaveLogo((color) => setColors({ ...colors, [part]: color }))}
    />
  )

  const create = () => {
    const finished = finishBase()
    if (!finished) return
    const { font, firmware } = finishSteps(decorate(finished))
    const design: FontDesign = {
      text: {
        typeface,
        style: DEFAULT_TEXT_STYLE,
        groups: TEXT_GROUPS.map(({ id }) => id),
      },
      graphics: {
        icons: { id: packId, color: colors.icons },
        crosshair: { id: crosshair, color: colors.crosshair },
        horizon: { id: horizon, color: colors.horizon },
        compass: { id: compass, color: colors.compass },
        logo,
        logoColor: colors.logo,
        effect: DEFAULT_TEXT_STYLE.effect,
      },
    }
    onCreate({ name: 'My font', font: { ...font, design }, firmware })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <PreviewDialogContent>
        <PreviewHeader
          title="Create a font"
          description="Start with a complete set of text and icons, then replace what you like."
        />

        <PreviewColumns
          preview={
            draft ? (
              <OsdPreview
                font={draft.font}
                firmware={draft.firmware}
                screen={findScreen(shownScreens, screenId)}
                isPlaying
              />
            ) : (
              <div className="aspect-[53/30] rounded-lg bg-muted" />
            )
          }
          isUpdating={isLoading || isBaseBusy || isDraftBusy}
        >
          <div className="flex items-center gap-2">
            <span className="mr-auto text-sm font-medium">Firmware</span>
            <FirmwareSelect value={firmware} onChange={leaveLogo(setFirmware)} className="w-36" />
          </div>
          <TypefaceSelect
            value={typeface}
            failed={typefaceFailed}
            onChange={leaveLogo(setTypeface)}
          />
          <IconPackSelect
            title={colorTitle('Icon style', 'icons')}
            value={packId}
            onChange={leaveLogo(setPackId)}
          />
          <CrosshairSelect
            title={colorTitle('Crosshair', 'crosshair')}
            value={crosshair}
            onChange={leaveLogo(setCrosshair)}
          />
          <HorizonSelect
            title={colorTitle('Horizon', 'horizon')}
            value={horizon}
            onChange={leaveLogo(setHorizon)}
          />
          <CompassSelect
            title={colorTitle('Compass', 'compass')}
            value={compass}
            onChange={leaveLogo(setCompass)}
          />
          {logoScreen && (
            <LogoField
              value={logo}
              color={colors.logo}
              onEdit={() => setScreenId(logoScreen.id)}
              onChange={setLogo}
              onColorChange={(logo) => setColors({ ...colors, logo })}
            />
          )}
          {iconsFailed && (
            <p className="text-sm text-destructive">Could not load the icons. Try again.</p>
          )}
        </PreviewColumns>

        <PreviewFooter
          screens={screens}
          screen={findScreen(screens, screenId)}
          onScreenChange={setScreenId}
        >
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!draft || !isReady} onClick={create}>
            Create
          </Button>
        </PreviewFooter>
      </PreviewDialogContent>
    </Dialog>
  )
}
