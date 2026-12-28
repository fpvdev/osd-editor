import { DownloadIcon, ImportIcon, Settings2Icon, TypeIcon, UsbIcon } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'

import { AppHeader } from '@/components/AppHeader'
import { ElementMenu } from '@/components/ElementMenu'
import { ElementPanel } from '@/components/ElementPanel'
import { HeaderButton, UndoButtons } from '@/components/HeaderButtons'
import { OsdCanvas } from '@/components/OsdCanvas'
import { ParamsExportDialog } from '@/components/ParamsExportDialog'
import { ScreenNotes } from '@/components/ScreenNotes'
import { ScreenStage } from '@/components/ScreenStage'
import { ViewFontDialog } from '@/components/ViewFontDialog'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { useAnalogFont } from '@/hooks/useAnalogFont'
import { useElementKeys } from '@/hooks/useElementKeys'
import { useElements } from '@/hooks/useElements'
import { canConnect, type FlightControllerState } from '@/hooks/useFlightController'
import { useParamChanges } from '@/hooks/useParamChanges'
import { useUnsavedWarning } from '@/hooks/useUnsavedWarning'
import { useViewFont } from '@/hooks/useViewFont'
import type { ParamFile } from '@/lib/ardupilot/recent'
import { createModel } from '@/lib/osd/firmwares'
import { FALLBACK_DISPLAY } from '@/lib/osd/goggles'
import type { ImportedScreens } from '@/lib/osd/importScreens'
import { gridLabel } from '@/lib/osd/model'
import { screenWarnings } from '@/lib/osd/warnings'
import { SECTIONS } from '@/lib/sections'
import { cn } from '@/lib/utils'

import { useScreenView } from '../hooks/useScreenView'

import { AnalogFontDialog } from './AnalogFontDialog'
import { FlightControllerDialog } from './FlightControllerDialog'
import { ImportDialog } from './ImportDialog'
import { OsdSettingsDialog } from './OsdSettingsDialog'
import { ScreenOptions } from './ScreenOptions'
import { ScreenToolbar } from './ScreenToolbar'

/** The picture is as wide as its height allows, with a few lines of notes under it. */
const PICTURE_WIDTH = 'lg:[--picture:max(28rem,(100svh-12.125rem)*16/9)]'

const NOT_SAVED =
  'The browser did not let the app save this layout. Export it before you close the page.'

type OpenDialog = 'font' | 'settings' | 'import' | 'device' | 'export'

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
  const model = useMemo(() => createModel(source), [source])
  const edited = useParamChanges(layout, model.format)
  const { base, params: values, changes, history, apply, step, canUndo, canRedo } = edited
  const { isAtRisk, markExported } = useUnsavedWarning(isSaveFailed, history)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)

  const [screen, setScreen] = useState(() => {
    const { id } =
      model.screens.find((item) => model.isScreenOn(values, item.id)) ?? model.screens[0]

    return id
  })

  const view = useScreenView(model.goggles, values, apply)
  const viewFont = useViewFont(model.symbolSet(values), model.firmware)
  const selectedFont = model.analogFonts.selected(values)
  const analogFont = useAnalogFont(selectedFont, model.analogFonts.load, model.firmware)
  const font = view.isAnalog ? analogFont.font : viewFont.font

  const supported = useMemo(
    () => model.displayOf(view.goggles, values, screen, view.camera),
    [model, view.goggles, values, screen, view.camera],
  )

  const display = supported ?? FALLBACK_DISPLAY
  const target = { model, values, screen, display }
  const elements = useElements(target, apply)
  const { measures, shownValues, shownMeasures, selection } = elements

  const scene = useMemo(
    () => model.createScene(shownValues, screen, view.scene, display),
    [model, shownValues, screen, view.scene, display],
  )

  useElementKeys(elements)

  useEffect(
    () => onChange({ name, source, isNew, isDevice, history }),
    [name, source, isNew, isDevice, history, onChange],
  )

  const screenState = {
    values,
    screen,
    measures,
    isSupported: supported !== null,
    isAnalog: view.isAnalog,
  }

  const warnings = screenWarnings(model, screenState, viewFont.firmware)

  const screenLabel = model.screens.find(({ id }) => id === screen)!.label
  const exportNote = model.exportNote(base, changes)
  const closeDialog = () => setDialog(null)

  const importScreens = ({ changes: added, screens }: ImportedScreens) => {
    apply(added)

    if (!screens.includes(screen)) {
      setScreen(screens[0])
    }

    closeDialog()
  }

  const openDevice = () => {
    if (device.reading?.firmware !== model.firmware) {
      device.cancel()
    }

    setDialog('device')
  }

  return (
    <>
      <AppHeader
        section={SECTIONS.osd}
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
        <HeaderButton
          label="Import"
          icon={<ImportIcon />}
          className="max-sm:hidden"
          onClick={() => setDialog('import')}
        />
        {canConnect() && <HeaderButton label="Write" icon={<UsbIcon />} onClick={openDevice} />}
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
          screens={model.screens}
          screen={screen}
          goggles={model.goggles.options}
          isOn={(id) => model.isScreenOn(values, id)}
          view={view}
          onScreenChange={setScreen}
        >
          <ScreenOptions
            target={target}
            measures={measures}
            isAnalog={view.isAnalog}
            onApply={apply}
            onImport={() => setDialog('import')}
          />
        </ScreenToolbar>

        <div className="flex flex-col gap-3 lg:grid lg:gap-6 lg:grid-cols-[minmax(0,var(--picture))_minmax(19rem,1fr)] lg:items-start">
          <div className="top-18 max-lg:contents lg:sticky lg:space-y-3">
            <div className="relative -mx-4 bg-background px-4 max-lg:tall:sticky max-lg:top-14 max-lg:z-20 max-lg:py-2">
              <ScreenStage
                display={display}
                hasGrid={view.hasGrid}
                hasCenter={view.hasCenter}
                labels={model.labels}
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
                    label={`OSD, ${screenLabel.toLowerCase()}`}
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
            {!model.isScreenOn(values, screen) && (
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <p className="text-muted-foreground">{screenLabel} is off.</p>
                <Button variant="secondary" size="sm" onClick={() => apply(model.turnOn(screen))}>
                  Turn on
                </Button>
              </div>
            )}
            <ScreenNotes
              warnings={isAtRisk ? [NOT_SAVED, ...warnings] : warnings}
              note={model.note(screenState)}
            />
          </div>

          <div className="lg:sticky lg:top-18 lg:flex lg:h-[calc(100svh-8.625rem)] lg:flex-col [&>*]:lg:h-full">
            <ElementPanel
              model={model}
              values={shownValues}
              screen={screen}
              measures={shownMeasures}
              selection={selection}
              onSelect={elements.select}
              onToggle={elements.toggle}
              onNudge={elements.nudge}
              onAlign={elements.align}
              onPlace={elements.place}
              onLook={elements.setLook}
            />
          </div>
        </div>
      </main>

      {dialog === 'font' && view.isAnalog && (
        <AnalogFontDialog
          fonts={model.analogFonts}
          font={analogFont}
          selected={selectedFont}
          onSelect={(id) => apply(model.analogFonts.select(id))}
          onClose={closeDialog}
        />
      )}
      {dialog === 'font' && !view.isAnalog && (
        <ViewFontDialog current={viewFont.name} onChoose={viewFont.choose} onClose={closeDialog} />
      )}
      {dialog === 'settings' && (
        <OsdSettingsDialog
          settings={model.settings(values, view.isAnalog)}
          onApply={apply}
          onClose={closeDialog}
        />
      )}
      {dialog === 'import' && (
        <ImportDialog
          device={device}
          model={model}
          values={values}
          goggles={view.goggles}
          onImport={importScreens}
          onClose={closeDialog}
        />
      )}
      {dialog === 'device' && (
        <FlightControllerDialog
          device={device}
          model={model}
          name={name}
          layout={values}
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
          scopes={model.exportScopes(changes)}
          format={model.format}
          guide={model.guide}
          describe={model.describe}
          onExported={markExported}
          onClose={closeDialog}
        >
          {exportNote && <p className="text-pretty text-muted-foreground">{exportNote}</p>}
        </ParamsExportDialog>
      )}
    </>
  )
}
