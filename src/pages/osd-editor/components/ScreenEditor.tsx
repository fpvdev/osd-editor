import { DownloadIcon, Settings2Icon, TypeIcon, UsbIcon } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { AppHeader } from '@/components/AppHeader'
import { HeaderButton, UndoButtons } from '@/components/HeaderButtons'
import { OsdCanvas } from '@/components/OsdCanvas'
import { ParamsExportDialog } from '@/components/ParamsExportDialog'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { canConnect, type FlightControllerState } from '@/hooks/useFlightController'
import { useParamChanges } from '@/hooks/useParamChanges'
import { useUnsavedWarning } from '@/hooks/useUnsavedWarning'
import { loadFont } from '@/lib/ardupilot/analogFonts'
import { osdScopes } from '@/lib/ardupilot/exportScopes'
import { displayOf, FALLBACK_DISPLAY, gridLabel, symbolSet } from '@/lib/ardupilot/goggles'
import { availableElements } from '@/lib/ardupilot/layout'
import { param, SCREENS, type Params } from '@/lib/ardupilot/params'
import type { ParamFile } from '@/lib/ardupilot/recent'
import { createScene } from '@/lib/ardupilot/scene'
import { nextVersionNote, screenWarnings } from '@/lib/ardupilot/screenNotices'
import { SECTIONS } from '@/lib/sections'
import { cn } from '@/lib/utils'

import { useAnalogFont } from '../hooks/useAnalogFont'
import { useElementKeys } from '../hooks/useElementKeys'
import { useElements } from '../hooks/useElements'
import { useScreenView } from '../hooks/useScreenView'
import { useViewFont } from '../hooks/useViewFont'

import { AnalogFontDialog } from './AnalogFontDialog'
import { ElementMenu } from './ElementMenu'
import { ElementPanel } from './ElementPanel'
import { FlightControllerDialog } from './FlightControllerDialog'
import { OsdSettingsDialog } from './OsdSettingsDialog'
import { ScreenNotes } from './ScreenNotes'
import { ScreenOptions } from './ScreenOptions'
import { ScreenStage } from './ScreenStage'
import { ScreenToolbar } from './ScreenToolbar'
import { ViewFontDialog } from './ViewFontDialog'

/** The picture is as wide as its height allows, with a few lines of notes under it. */
const PICTURE_WIDTH = 'lg:[--picture:max(28rem,(100svh-12.125rem)*16/9)]'

const NOT_SAVED =
  'The browser did not let the app save this layout. Export it before you close the page.'

const isScreenOn = (params: Params, screen: number) => param(params, `OSD${screen}_ENABLE`) !== 0

type OpenDialog = 'font' | 'settings' | 'device' | 'export'

interface ScreenEditorProps {
  layout: ParamFile
  device: FlightControllerState
  isSaveFailed: boolean
  /** Shown above the editor. */
  children?: ReactNode
  onChange: (layout: ParamFile) => void
  onRename: (name: string) => void
  /** Called before a link of the header leaves the page. */
  onLeave: () => void
}

export function ScreenEditor(props: ScreenEditorProps) {
  const { layout, device, isSaveFailed, children, onChange, onRename, onLeave } = props
  const { name, source, isNew, isDevice } = layout
  const { base, params, changes, history, apply, step, canUndo, canRedo } = useParamChanges(layout)
  const { isAtRisk, markExported } = useUnsavedWarning(isSaveFailed, history)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)

  const [screen, setScreen] = useState(
    () => SCREENS.find((number) => isScreenOn(params, number)) ?? SCREENS[0],
  )

  const view = useScreenView(params)
  const viewFont = useViewFont(symbolSet(params))
  const analogFont = useAnalogFont(param(params, 'OSD_FONT'), loadFont)
  const font = view.isAnalog ? analogFont.font : viewFont.font

  const supported = useMemo(
    () => displayOf(view.goggles, params, screen, view.camera),
    [view.goggles, params, screen, view.camera],
  )

  const display = supported ?? FALLBACK_DISPLAY

  const available = useMemo(() => availableElements(base), [base])
  const elements = useElements({ params, screen, display, apply })
  const { measures, shownParams, shownMeasures, selection } = elements

  const scene = useMemo(
    () => createScene(shownParams, screen, view.scene, display),
    [shownParams, screen, view.scene, display],
  )

  useElementKeys(elements)

  useEffect(
    () => onChange({ name, source, isNew, isDevice, history }),
    [name, source, isNew, isDevice, history, onChange],
  )

  const screenState = {
    params,
    screen,
    measures,
    isSupported: supported !== null,
    isAnalog: view.isAnalog,
  }

  const warnings = screenWarnings(screenState, viewFont.firmware)

  const addedScreens = SCREENS.filter(
    (number) => changes.get(`OSD${number}_ENABLE`) && !base.get(`OSD${number}_ENABLE`),
  )

  const closeDialog = () => setDialog(null)

  return (
    <>
      <AppHeader
        section={SECTIONS.ardupilot}
        title={name}
        badge={gridLabel(display)}
        onRename={onRename}
        onLeave={onLeave}
        isWide
      >
        <UndoButtons canUndo={canUndo} canRedo={canRedo} onStep={step} />
        <HeaderButton label="Font" icon={<TypeIcon />} onClick={() => setDialog('font')} />
        <HeaderButton
          label="Settings"
          icon={<Settings2Icon />}
          onClick={() => setDialog('settings')}
        />
        {canConnect() && (
          <HeaderButton label="Write" icon={<UsbIcon />} onClick={() => setDialog('device')} />
        )}
        <HeaderButton
          label="Export"
          icon={<DownloadIcon />}
          variant="default"
          onClick={() => setDialog('export')}
        />
      </AppHeader>

      <main
        className={cn(
          'mx-auto px-4 py-4 sm:px-6 lg:max-w-[calc(var(--picture)+38.5rem)]',
          PICTURE_WIDTH,
        )}
      >
        {children}
        <ScreenToolbar
          screen={screen}
          isOn={(number) => isScreenOn(params, number)}
          view={view}
          onScreenChange={setScreen}
        >
          <ScreenOptions
            params={params}
            screen={screen}
            measures={measures}
            grid={display.visible}
            isAnalog={view.isAnalog}
            onApply={apply}
          />
        </ScreenToolbar>

        <div className="flex flex-col gap-3 lg:grid lg:gap-6 lg:grid-cols-[minmax(0,var(--picture))_minmax(19rem,1fr)] lg:items-start">
          <div className="top-18 max-lg:contents lg:sticky lg:space-y-3">
            <div className="relative -mx-4 bg-background px-4 max-lg:tall:sticky max-lg:top-14 max-lg:z-20 max-lg:py-2">
              <ScreenStage
                display={display}
                hasGrid={view.hasGrid}
                hasCenter={view.hasCenter}
                measures={shownMeasures}
                selection={selection}
                onSelect={elements.select}
                onDrag={elements.drag}
                onDrop={elements.drop}
                onCancel={elements.cancelDrag}
                menu={<ElementMenu elements={elements} />}
              >
                {font ? (
                  <OsdCanvas
                    font={font}
                    scene={scene}
                    label={`OSD screen ${screen}`}
                    camera={view.camera}
                    isPlaying={view.isPlaying}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-muted/50">
                    <Spinner aria-label="Loading the font" />
                  </div>
                )}
              </ScreenStage>
            </div>
            {!isScreenOn(params, screen) && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <p className="text-muted-foreground">Screen {screen} is off.</p>
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => apply([[`OSD${screen}_ENABLE`, 1]])}
                >
                  Turn on
                </Button>
              </div>
            )}
            <ScreenNotes
              warnings={isAtRisk ? [NOT_SAVED, ...warnings] : warnings}
              note={nextVersionNote(screenState)}
            />
          </div>

          <div className="lg:sticky lg:top-18 lg:flex lg:h-[calc(100svh-8.625rem)] lg:flex-col [&>*]:lg:h-full">
            <ElementPanel
              params={shownParams}
              screen={screen}
              elements={available}
              measures={shownMeasures}
              selection={selection}
              onSelect={elements.select}
              onToggle={elements.toggle}
              onNudge={elements.nudge}
              onAlign={elements.align}
              onPlace={elements.place}
            />
          </div>
        </div>
      </main>

      {dialog === 'font' && view.isAnalog && (
        <AnalogFontDialog
          font={analogFont}
          selected={param(params, 'OSD_FONT')}
          onSelect={(id) => apply([['OSD_FONT', id]])}
          onClose={closeDialog}
        />
      )}
      {dialog === 'font' && !view.isAnalog && (
        <ViewFontDialog current={viewFont.name} onChoose={viewFont.choose} onClose={closeDialog} />
      )}
      {dialog === 'settings' && (
        <OsdSettingsDialog
          params={params}
          isAnalog={view.isAnalog}
          onApply={apply}
          onClose={closeDialog}
        />
      )}
      {dialog === 'device' && (
        <FlightControllerDialog
          device={device}
          name={name}
          layout={params}
          onWritten={markExported}
          onClose={closeDialog}
        />
      )}
      {dialog === 'export' && (
        <ParamsExportDialog
          name={name}
          source={source}
          base={base}
          changes={changes}
          scopes={osdScopes(changes)}
          onExported={markExported}
          onClose={closeDialog}
        >
          {addedScreens.length > 0 && (
            <p className="text-pretty text-muted-foreground">
              Screen {addedScreens.join(', ')} was off, and the flight controller shows the
              parameters of its elements only after it is on. Write the file, refresh the parameters
              and write the file again.
            </p>
          )}
        </ParamsExportDialog>
      )}
    </>
  )
}
