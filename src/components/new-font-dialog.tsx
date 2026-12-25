import { useCallback, useMemo, useState } from 'react'
import { CompassSelect } from '@/components/compass-select'
import { CrosshairSelect } from '@/components/crosshair-select'
import { EffectField } from '@/components/fields'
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
  SettingsTabs,
} from '@/components/preview-dialog'
import { TextStyleFields } from '@/components/text-style-fields'
import { TypefaceSelect } from '@/components/typeface-select'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { useIconPack } from '@/hooks/use-icon-pack'
import { useLoadedFamily } from '@/hooks/use-loaded-family'
import { useLoadedLogo } from '@/hooks/use-loaded-logo'
import { usePreviewScreen } from '@/hooks/use-preview-screen'
import { useSteps } from '@/hooks/use-steps'
import { createPictures, NEW_FONT_PAGES, writeWords } from '@/lib/edit/create'
import type { CompassStyle } from '@/lib/edit/compasses'
import type { CrosshairStyle } from '@/lib/edit/crosshairs'
import type { FontDesign } from '@/lib/edit/design'
import { applyChanges } from '@/lib/edit/history'
import type { HorizonStyle } from '@/lib/edit/horizons'
import type { IconStyle } from '@/lib/edit/icon-packs'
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

const LOGO_TAB = 'logo'
const DEFAULT_COLOR = DEFAULT_TEXT_STYLE.colors[0]

const DEFAULT_COLORS = {
  icons: DEFAULT_COLOR,
  crosshair: DEFAULT_COLOR,
  horizon: DEFAULT_COLOR,
  compass: DEFAULT_COLOR,
  logo: DEFAULT_COLOR,
}

interface Draft {
  font: OsdFont
  firmware: Firmware
  family: string
  /** Whether the icons have colors of their own. */
  isColorful: boolean
}

interface NewFontDialogProps {
  onCreate: (font: LoadedFont) => void
  onClose: () => void
}

export function NewFontDialog({ onCreate, onClose }: NewFontDialogProps) {
  const [tab, setTab] = useState('font')
  const [firmware, setFirmware] = useState<Firmware>('betaflight')
  const [typeface, setTypeface] = useState(DEFAULT_TYPEFACE)
  const [textStyle, setTextStyle] = useState(DEFAULT_TEXT_STYLE)
  const [packId, setPackId] = useState<IconStyle>('outline')
  const [crosshair, setCrosshair] = useState<CrosshairStyle>('diagonal')
  const [horizon, setHorizon] = useState<HorizonStyle>('dashes')
  const [compass, setCompass] = useState<CompassStyle>('ticks')
  const [logo, setLogo] = useState<Logo>('YOUR LOGO')
  const [colors, setColors] = useState(DEFAULT_COLORS)
  const [effect, setEffect] = useState(DEFAULT_TEXT_STYLE.effect)
  const { family, isReady, failed: typefaceFailed } = useLoadedFamily(typeface)
  const drawnLogo = useLoadedLogo(logo, typeface)
  const { pack, failed: iconsFailed } = useIconPack(packId)

  const screens = osdScreens(firmware)
  const { screenId, setScreenId, logoScreen, leaveLogo } = usePreviewScreen(screens)

  const { stretch, thickness, colors: pageColors } = textStyle
  const drawPictures = useMemo(
    () =>
      family && pack
        ? function* (): Steps<Draft> {
            const style = { ...DEFAULT_TEXT_STYLE, family, effect, colors: pageColors }
            return {
              font: yield* createPictures(firmware, FHD_TILE, style, pack, colors.icons),
              firmware,
              family,
              isColorful: Boolean(pack.accents),
            }
          }
        : null,
    [firmware, family, pack, colors.icons, effect, pageColors],
  )
  const write = useCallback(
    function* (draft: Draft): Steps<Draft> {
      const { font, firmware, family, isColorful } = draft
      const style = { ...textStyle, family }
      return { ...draft, font: yield* writeWords(font, firmware, style, isColorful) }
    },
    [textStyle],
  )
  const decorate = useCallback(
    function* (draft: Draft): Steps<Draft> {
      const { font, firmware, family } = draft
      const isColored = hasColorPages(firmware, pageCount(font))
      const styleOf = (color: string) => ({
        ...DEFAULT_TEXT_STYLE,
        family,
        stretch,
        thickness,
        effect,
        colors: isColored ? pageColors.with(0, color) : [color],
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
      return { ...draft, font: applyChanges(font, new Map(changes)) }
    },
    [crosshair, horizon, compass, drawnLogo, colors, pageColors, effect, stretch, thickness],
  )
  const { value: pictures, isBusy: isDrawing, finish: finishPictures } = useSteps(drawPictures)
  const writePictures = useMemo(() => pictures && (() => write(pictures)), [pictures, write])
  const { value: written, isBusy: isWriting } = useSteps(writePictures)
  const decorateWritten = useMemo(() => written && (() => decorate(written)), [written, decorate])
  const { value: draft, isBusy: isDecorating } = useSteps(decorateWritten)
  const isLoading = (!isReady && !typefaceFailed) || (!pack && !iconsFailed)
  const shownScreens = osdScreens(draft?.firmware ?? firmware)

  const colorProps = (part: keyof typeof colors) => ({
    color: colors[part],
    onColorChange: leaveLogo((color: string) => setColors({ ...colors, [part]: color })),
  })

  const create = () => {
    const finished = finishPictures()
    if (!finished) return
    const { font, firmware } = finishSteps(decorate(finishSteps(write(finished))))
    const design: FontDesign = {
      text: {
        typeface,
        style: textStyle,
        groups: TEXT_GROUPS.map(({ id }) => id),
      },
      graphics: {
        icons: { id: packId, color: colors.icons },
        crosshair: { id: crosshair, color: colors.crosshair },
        horizon: { id: horizon, color: colors.horizon },
        compass: { id: compass, color: colors.compass },
        logo,
        logoColor: colors.logo,
        effect,
      },
    }
    onCreate({ name: 'My font', font: { ...font, design }, firmware })
  }

  const pages = NEW_FONT_PAGES[firmware]
  const colorPages = hasColorPages(firmware, pages) ? pages : null
  const tabs = [
    {
      id: 'font',
      label: 'Font',
      content: (
        <>
          <TypefaceSelect
            value={typeface}
            failed={typefaceFailed}
            onChange={leaveLogo(setTypeface)}
          />
          <TextStyleFields
            value={textStyle}
            onChange={leaveLogo(setTextStyle)}
            firmware={firmware}
            colorPages={colorPages}
            shownPages={Array.from({ length: colorPages ?? 0 }, (_, page) => page)}
          />
        </>
      ),
    },
    {
      id: 'graphics',
      label: 'Graphics',
      content: (
        <>
          <IconPackSelect {...colorProps('icons')} value={packId} onChange={leaveLogo(setPackId)} />
          <CrosshairSelect
            {...colorProps('crosshair')}
            value={crosshair}
            onChange={leaveLogo(setCrosshair)}
          />
          <HorizonSelect
            {...colorProps('horizon')}
            value={horizon}
            onChange={leaveLogo(setHorizon)}
          />
          <CompassSelect
            {...colorProps('compass')}
            value={compass}
            onChange={leaveLogo(setCompass)}
          />
          <EffectField value={effect} onChange={setEffect} />
        </>
      ),
    },
  ]
  if (logoScreen) {
    tabs.push({
      id: LOGO_TAB,
      label: 'Logo',
      content: (
        <div className="min-w-0 stacked:col-span-2">
          <LogoField
            value={logo}
            color={colors.logo}
            onEdit={() => setScreenId(logoScreen.id)}
            onChange={setLogo}
            onColorChange={(logo) => setColors({ ...colors, logo })}
          />
        </div>
      ),
    })
  }

  const changeFirmware = (next: Firmware) => {
    const nextLogo = osdScreens(next).find(({ hasLogo }) => hasLogo)
    leaveLogo(setFirmware)(next)
    if (tab !== LOGO_TAB) return
    if (nextLogo) setScreenId(nextLogo.id)
    else setTab('font')
  }

  const changeTab = (id: string) => {
    leaveLogo(setTab)(id)
    if (id === LOGO_TAB && logoScreen) setScreenId(logoScreen.id)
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
          isUpdating={isLoading || isDrawing || isWriting || isDecorating}
        >
          <div className="flex items-center gap-2 stacked:col-span-2">
            <span className="mr-auto text-sm font-medium">Firmware</span>
            <FirmwareSelect value={firmware} onChange={changeFirmware} className="w-36" />
          </div>
          <SettingsTabs tabs={tabs} value={tab} onChange={changeTab} />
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
