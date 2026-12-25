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
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useIconPack } from '@/hooks/use-icon-pack'
import { useLoadedFamily } from '@/hooks/use-loaded-family'
import { useLoadedLogo } from '@/hooks/use-loaded-logo'
import { useSteps } from '@/hooks/use-steps'
import { createFont } from '@/lib/edit/create'
import type { CompassId } from '@/lib/edit/compasses'
import type { CrosshairId } from '@/lib/edit/crosshairs'
import { applyChanges } from '@/lib/edit/history'
import type { HorizonId } from '@/lib/edit/horizons'
import type { IconPackId } from '@/lib/edit/icon-packs'
import { redrawLogo, type Logo } from '@/lib/edit/logo'
import { redrawMarks } from '@/lib/edit/redraw-graphics'
import type { MarkStyles } from '@/lib/edit/template'
import { DEFAULT_TEXT_STYLE } from '@/lib/edit/text'
import { DEFAULT_TYPEFACE } from '@/lib/edit/typefaces'
import type { LoadedFont } from '@/lib/font/load'
import { FHD_TILE, HD_TILE, pageCount, type OsdFont } from '@/lib/font/types'
import { osdScreens } from '@/lib/osd'
import type { Screen } from '@/lib/osd/screen'
import { finishSteps, type Steps } from '@/lib/steps'
import { hasColorPages, type Firmware } from '@/lib/symbols'

const SIZES = [
  { id: '36', label: '1080p', hint: '36 × 54 glyphs', tile: FHD_TILE },
  { id: '24', label: '720p', hint: '24 × 36 glyphs', tile: HD_TILE },
]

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
      <ColorField label="Color" value={color} onChange={onChange} />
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
  const [size, setSize] = useState(SIZES[0])
  const [typeface, setTypeface] = useState(DEFAULT_TYPEFACE)
  const [packId, setPackId] = useState<IconPackId>('outline')
  const [crosshair, setCrosshair] = useState<CrosshairId>('diagonal')
  const [horizon, setHorizon] = useState<HorizonId>('dashes')
  const [compass, setCompass] = useState<CompassId>('ticks')
  const [logo, setLogo] = useState<Logo>('YOUR LOGO')
  const [colors, setColors] = useState(DEFAULT_COLORS)
  const [screenId, setScreenId] = useState('flight')
  const { family, isReady, failed: typefaceFailed } = useLoadedFamily(typeface)
  const drawnLogo = useLoadedLogo(logo, typeface)
  const { pack, failed: iconsFailed } = useIconPack(packId)

  const screens = osdScreens(firmware)
  const logoScreen = screens.find(({ hasLogo }) => hasLogo)

  const createBase = useMemo(
    () =>
      family && pack
        ? function* (): Steps<Draft> {
            const style = { ...DEFAULT_TEXT_STYLE, family }
            return {
              font: yield* createFont(firmware, size.tile, style, pack, colors.icons),
              firmware,
              family,
            }
          }
        : null,
    [firmware, size, family, pack, colors.icons],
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
  const { value: base, finish: finishBase } = useSteps(createBase)
  const decorateBase = useMemo(() => base && (() => decorate(base)), [base, decorate])
  const { value: draft } = useSteps(decorateBase)
  const shownScreens = osdScreens(draft?.firmware ?? firmware)

  const colorTitle = (label: string, part: keyof typeof colors) => (
    <ColorTitle
      label={label}
      color={colors[part]}
      onChange={(color) => setColors({ ...colors, [part]: color })}
    />
  )

  const create = () => {
    const finished = finishBase()
    if (!finished) return
    const { font, firmware } = finishSteps(decorate(finished))
    onCreate({ name: 'My font', font, firmware })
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
        >
          <div className="flex items-center gap-2">
            <span className="mr-auto text-sm font-medium">Firmware</span>
            <FirmwareSelect value={firmware} onChange={setFirmware} className="w-28" />
            <ToggleGroup
              type="single"
              variant="outline"
              spacing={0}
              aria-label="Made for"
              value={size.id}
              onValueChange={(id) => setSize(SIZES.find((option) => option.id === id) ?? size)}
            >
              {SIZES.map(({ id, label, hint }) => (
                <ToggleGroupItem key={id} value={id} title={hint} className="px-2">
                  {label}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <TypefaceSelect value={typeface} failed={typefaceFailed} onChange={setTypeface} />
          <IconPackSelect
            title={colorTitle('Icon style', 'icons')}
            value={packId}
            onChange={setPackId}
          />
          <CrosshairSelect
            title={colorTitle('Crosshair', 'crosshair')}
            value={crosshair}
            onChange={setCrosshair}
          />
          <HorizonSelect
            title={colorTitle('Horizon', 'horizon')}
            value={horizon}
            onChange={setHorizon}
          />
          <CompassSelect
            title={colorTitle('Compass', 'compass')}
            value={compass}
            onChange={setCompass}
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
