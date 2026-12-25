import { useEffect, useEffectEvent, useMemo, useState, type ReactNode } from 'react'
import {
  ClipboardPasteIcon,
  CopyIcon,
  DownloadIcon,
  EyeOffIcon,
  Grid3x3Icon,
  InfoIcon,
  PauseIcon,
  PlayIcon,
  Settings2Icon,
  TriangleAlertIcon,
  TypeIcon,
  UsbIcon,
} from 'lucide-react'
import { AppHeader } from '@/components/app-header'
import { CenterLinesIcon } from '@/components/center-lines-icon'
import { ElementPanel } from '@/components/element-panel'
import { FlightControllerDialog } from '@/components/flight-controller-dialog'
import { HeaderButton, UndoButtons } from '@/components/header-buttons'
import { OsdSettingsDialog } from '@/components/osd-settings-dialog'
import { ParamsExportDialog } from '@/components/params-export-dialog'
import { ScreenCanvas } from '@/components/screen-canvas'
import { ScreenOptions } from '@/components/screen-options'
import { ScreenStage } from '@/components/screen-stage'
import { Button } from '@/components/ui/button'
import {
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuShortcut,
} from '@/components/ui/context-menu'
import { Spinner } from '@/components/ui/spinner'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Toggle } from '@/components/ui/toggle'
import { ViewOptions } from '@/components/view-options'
import { ViewFontDialog } from '@/components/view-font-dialog'
import { canConnect, type FlightControllerState } from '@/hooks/use-flight-controller'
import { useParamChanges, type Changes } from '@/hooks/use-param-changes'
import { useStoredChoice, useStoredText } from '@/hooks/use-stored-choice'
import { isDialogOpen, isTyping } from '@/hooks/use-undo-keys'
import { useUnsavedWarning } from '@/hooks/use-unsaved-warning'
import { useViewFont } from '@/hooks/use-view-font'
import type { ElementId } from '@/lib/ardupilot/draw'
import { SCENES, type SceneId } from '@/lib/ardupilot/flight'
import {
  CAMERAS,
  displayOf,
  FALLBACK_DISPLAY,
  GOGGLES,
  gridLabel,
  isDisplayPort,
  RESOLUTIONS,
  resolutionOf,
  symbolSet,
} from '@/lib/ardupilot/goggles'
import { isOsdParam } from '@/lib/ardupilot/file'
import { ELEMENT_LABELS } from '@/lib/ardupilot/labels'
import {
  alignElements,
  availableElements,
  enableElement,
  measureScreen,
  moveElements,
  type Measures,
} from '@/lib/ardupilot/layout'
import { elementOf, param, SCREENS } from '@/lib/ardupilot/params'
import type { ParamFile } from '@/lib/ardupilot/recent'
import { SECTIONS } from '@/lib/sections'
import { FIRMWARES, type Firmware } from '@/lib/symbols'
import { cn, IS_MAC } from '@/lib/utils'

const NO_SELECTION: Set<ElementId> = new Set()

const NUDGES: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
/** They use the keys on their own. */
const CONTROLS = '[role="tab"], [role="combobox"], [role="listbox"], [role="menu"]'

const shortcut = (key: string) => (IS_MAC ? `⌘${key}` : `Ctrl+${key}`)

const nameOf = (firmware: Firmware) => FIRMWARES.find(({ id }) => id === firmware)?.label
const listNames = (ids: ElementId[]) => ids.map((id) => ELEMENT_LABELS[id].toLowerCase()).join(', ')

/** ArduPilot 4.8 no longer sends what is outside of OSDn_TXT_RES. */
const outsideResolution = (measures: Measures, resolution: number) => {
  const { columns, rows } = RESOLUTIONS[resolution] ?? RESOLUTIONS[0]
  return [...measures]
    .filter(
      ([, { area, isCut }]) =>
        !isCut && (area.x + area.columns > columns || area.y + area.rows > rows),
    )
    .map(([id]) => id)
}

/** The picture is as wide as its height allows, with a few lines of notes under it. */
const PICTURE_WIDTH = 'lg:[--picture:max(28rem,(100svh-12.125rem)*16/9)]'

const PRESSED = 'aria-pressed:border-primary/50 aria-pressed:text-primary'

type OpenDialog = 'font' | 'settings' | 'device' | 'export'

interface ScreenEditorProps {
  layout: ParamFile
  device: FlightControllerState
  isSaveFailed: boolean
  /** Shown above the editor. */
  children?: ReactNode
  onChange: (layout: ParamFile) => void
  onRename: (name: string) => void
  onHome: () => void
  onSection: () => void
}

export function ScreenEditor(props: ScreenEditorProps) {
  const { layout, device, isSaveFailed, children, onChange, onRename, onHome, onSection } = props
  const { name, source, isNew } = layout
  const { base, params, changes, history, apply, step, canUndo, canRedo } = useParamChanges(layout)
  const isOn = (screen: number) => param(params, `OSD${screen}_ENABLE`) !== 0
  const [screen, setScreen] = useState(() => SCREENS.find(isOn) ?? SCREENS[0])
  const [scene, setScene] = useState<SceneId>('flight')
  const [goggles, setGoggles] = useStoredChoice('goggles', GOGGLES, 'dji')
  const [camera, setCamera] = useStoredChoice('camera', CAMERAS, 'wide')
  const [grid, setGrid] = useStoredText('grid')
  const [center, setCenter] = useStoredText('center')
  const [isPlaying, setIsPlaying] = useState(
    () => !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  const [selected, setSelected] = useState(NO_SELECTION)
  const [copied, setCopied] = useState<{ id: ElementId; x: number; y: number }[]>([])
  const [dragged, setDragged] = useState<Changes | null>(null)
  const [dialog, setDialog] = useState<OpenDialog | null>(null)

  const symbols = symbolSet(params)
  const viewFont = useViewFont(symbols)
  const resolution = resolutionOf(params, screen)
  const supported = displayOf(goggles, params, screen)
  const display = supported ?? FALLBACK_DISPLAY
  const elements = useMemo(() => availableElements(base), [base])

  const measures = useMemo(() => measureScreen(params, screen, display), [params, screen, display])
  const shownParams = useMemo(
    () => (dragged ? new Map([...params, ...dragged]) : params),
    [params, dragged],
  )
  const shownMeasures = useMemo(
    () => (dragged ? measureScreen(shownParams, screen, display) : measures),
    [dragged, shownParams, screen, display, measures],
  )
  const selection = useMemo(
    () => new Set([...selected].filter((id) => measures.has(id))),
    [selected, measures],
  )

  useEffect(
    () => onChange({ name, source, isNew, history }),
    [name, source, isNew, history, onChange],
  )

  const { isAtRisk, markExported } = useUnsavedWarning(isSaveFailed, history)

  const moveBy = (distance: [number, number]) =>
    moveElements(params, screen, selection, measures, display, distance)

  const nudge = (distance: [number, number]) =>
    apply(moveBy(distance), `nudge ${screen} ${[...selection].join()}`)

  const toggle = (ids: ElementId[], isEnabled: boolean) => {
    if (isEnabled) {
      apply(ids.flatMap((id) => enableElement(params, screen, id, display)))
      setSelected(new Set(ids))
    } else {
      apply(ids.map((id) => [`OSD${screen}_${id}_EN`, 0]))
      setSelected(new Set([...selected].filter((id) => !ids.includes(id))))
    }
  }

  const hide = () => toggle([...selection], false)
  const copy = () =>
    setCopied([...selection].map((id) => ({ ...elementOf(params, screen, id), id })))
  const paste = () => {
    apply(
      copied.flatMap(({ id, x, y }): [string, number][] => [
        [`OSD${screen}_${id}_EN`, 1],
        [`OSD${screen}_${id}_X`, x],
        [`OSD${screen}_${id}_Y`, y],
      ]),
    )
    setSelected(new Set(copied.map(({ id }) => id)))
  }

  const drop = () => {
    if (dragged) apply(dragged)
    setDragged(null)
  }

  const handleKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || isTyping(event.target) || isDialogOpen()) return
    if (event.metaKey || event.ctrlKey) {
      const key = event.key.toLowerCase()
      const hasText = !window.getSelection()?.isCollapsed
      if (key === 'a') setSelected(new Set(measures.keys()))
      else if (key === 'c' && selection.size > 0 && !hasText) copy()
      else if (key === 'v' && copied.length > 0) paste()
      else return
      event.preventDefault()
      return
    }
    const isInControl = event.target instanceof Element && event.target.closest(CONTROLS)
    if (event.altKey || isInControl || selection.size === 0) return
    const direction = NUDGES[event.key]
    if (direction) {
      event.preventDefault()
      const distance = event.shiftKey ? 5 : 1
      nudge([direction[0] * distance, direction[1] * distance])
    } else if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      hide()
    } else if (event.key === 'Escape') {
      setDragged(null)
      setSelected(NO_SELECTION)
    }
  })
  useEffect(() => {
    const listener = (event: KeyboardEvent) => handleKeyDown(event)
    window.addEventListener('keydown', listener)
    return () => window.removeEventListener('keydown', listener)
  }, [])

  const addedScreens = SCREENS.filter(
    (screen) => changes.get(`OSD${screen}_ENABLE`) && !base.get(`OSD${screen}_ENABLE`),
  )
  const cut = [...measures].filter(([, { isCut }]) => isCut).map(([id]) => id)
  const outside = supported ? outsideResolution(measures, resolution) : []
  const resolutionName = `OSD${screen}_TXT_RES`
  const notices = [
    isAtRisk &&
      'The browser did not let the app save this layout. Export it before you close the page.',
    !supported && `These goggles do not support ${resolutionName} ${resolution}.`,
    !isDisplayPort(params) &&
      'OSD_TYPE in this file is not 5, so HD goggles will not show these screens.',
    viewFont.firmware &&
      viewFont.firmware !== symbols &&
      `The font of the preview is for ${nameOf(viewFont.firmware)}, but the flight controller sends ${nameOf(symbols)} symbols. Change the symbols in Settings or choose another font.`,
    cut.length > 0 && `Does not fit the screen of the goggles: ${listNames(cut)}.`,
  ].filter((notice) => notice !== false && notice !== null)

  const note =
    outside.length > 0 &&
    `ArduPilot 4.8 and later will cut everything outside ${gridLabel(RESOLUTIONS[resolution] ?? RESOLUTIONS[0])}, which is ${resolutionName} ${resolution}: ${listNames(outside)}. With that version choose a larger grid in the screen options.`

  return (
    <>
      <AppHeader
        section={SECTIONS.ardupilot.label}
        title={name}
        badge={gridLabel(display)}
        onRename={onRename}
        onHome={onHome}
        onSection={onSection}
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
        <div className="flex flex-wrap items-center gap-3 pb-4">
          <Tabs value={String(screen)} onValueChange={(value) => setScreen(Number(value))}>
            <TabsList aria-label="OSD screen">
              {SCREENS.map((number) => (
                <TabsTrigger
                  key={number}
                  value={String(number)}
                  title={isOn(number) ? undefined : 'This screen is off'}
                  className={isOn(number) ? 'px-2.5' : 'px-2.5 opacity-60'}
                >
                  <span className="max-sm:sr-only">Screen </span>
                  {number}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          <ScreenOptions
            params={params}
            screen={screen}
            measures={measures}
            grid={display.visible}
            onApply={apply}
          />
          <div className="flex flex-wrap items-center gap-3 max-sm:contents md:ml-auto">
            <div className="flex items-center gap-2 max-sm:order-last">
              <Tabs value={scene} onValueChange={(value) => setScene(value as SceneId)}>
                <TabsList aria-label="Scene">
                  {SCENES.map(({ id, label, title }) => (
                    <TabsTrigger key={id} value={id} title={title} className="px-1.5 sm:px-2.5">
                      {label}
                    </TabsTrigger>
                  ))}
                </TabsList>
              </Tabs>
              <Button
                variant="outline"
                size="icon"
                aria-label={isPlaying ? 'Pause' : 'Play'}
                title={isPlaying ? 'Pause' : 'Play'}
                onClick={() => setIsPlaying(!isPlaying)}
              >
                {isPlaying ? <PauseIcon /> : <PlayIcon />}
              </Button>
              <Toggle
                variant="outline"
                className={PRESSED}
                aria-label="Grid"
                title="Grid"
                pressed={grid !== null}
                onPressedChange={(isPressed) => setGrid(isPressed ? 'shown' : null)}
              >
                <Grid3x3Icon />
              </Toggle>
              <Toggle
                variant="outline"
                className={PRESSED}
                aria-label="Center lines"
                title="Center lines"
                pressed={center !== null}
                onPressedChange={(isPressed) => setCenter(isPressed ? 'shown' : null)}
              >
                <CenterLinesIcon />
              </Toggle>
            </div>
            <ViewOptions
              goggles={goggles}
              camera={camera}
              onGoggles={setGoggles}
              onCamera={setCamera}
            />
          </div>
        </div>

        <div className="flex flex-col gap-3 lg:grid lg:gap-6 lg:grid-cols-[minmax(0,var(--picture))_minmax(19rem,1fr)] lg:items-start">
          <div className="top-18 max-lg:contents lg:sticky lg:space-y-3">
            <div className="relative -mx-4 bg-background px-4 max-lg:tall:sticky max-lg:top-14 max-lg:z-20 max-lg:py-2">
              <ScreenStage
                display={display}
                hasGrid={grid !== null}
                hasCenter={center !== null}
                measures={shownMeasures}
                selection={selection}
                onSelect={setSelected}
                onDrag={(distance) => setDragged(moveBy(distance))}
                onDrop={drop}
                onCancel={() => setDragged(null)}
                menu={
                  <ContextMenuContent>
                    <ContextMenuItem disabled={selection.size === 0} onSelect={copy}>
                      <CopyIcon />
                      Copy
                      <ContextMenuShortcut>{shortcut('C')}</ContextMenuShortcut>
                    </ContextMenuItem>
                    <ContextMenuItem disabled={copied.length === 0} onSelect={paste}>
                      <ClipboardPasteIcon />
                      Paste
                      <ContextMenuShortcut>{shortcut('V')}</ContextMenuShortcut>
                    </ContextMenuItem>
                    <ContextMenuItem disabled={selection.size === 0} onSelect={hide}>
                      <EyeOffIcon />
                      Hide
                      <ContextMenuShortcut>{IS_MAC ? '⌫' : 'Del'}</ContextMenuShortcut>
                    </ContextMenuItem>
                  </ContextMenuContent>
                }
              >
                {viewFont.font ? (
                  <ScreenCanvas
                    font={viewFont.font}
                    params={shownParams}
                    screen={screen}
                    scene={scene}
                    display={display}
                    camera={camera}
                    isPlaying={isPlaying}
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center rounded-lg bg-muted/50">
                    <Spinner aria-label="Loading the font" />
                  </div>
                )}
              </ScreenStage>
            </div>
            {!isOn(screen) && (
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
            {notices.length > 0 && (
              <ul className="space-y-2 text-sm text-pretty text-muted-foreground">
                {notices.map((notice) => (
                  <li key={notice} className="flex gap-2">
                    <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-400" />
                    {notice}
                  </li>
                ))}
              </ul>
            )}
            {note && (
              <p className="flex gap-2 text-sm text-pretty text-muted-foreground">
                <InfoIcon className="mt-0.5 size-4 shrink-0" />
                {note}
              </p>
            )}
          </div>

          <div className="lg:sticky lg:top-18 lg:flex lg:h-[calc(100svh-8.625rem)] lg:flex-col [&>*]:lg:h-full">
            <ElementPanel
              params={shownParams}
              screen={screen}
              elements={elements}
              measures={shownMeasures}
              selection={selection}
              onSelect={setSelected}
              onToggle={toggle}
              onNudge={nudge}
              onAlign={(axis, edge) =>
                apply(alignElements(params, screen, selection, measures, display, axis, edge))
              }
              onPlace={(id, axis, value) => apply([[`OSD${screen}_${id}_${axis}`, value]])}
            />
          </div>
        </div>
      </main>

      {dialog === 'font' && (
        <ViewFontDialog
          current={viewFont.name}
          onChoose={viewFont.choose}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'settings' && (
        <OsdSettingsDialog params={params} onApply={apply} onClose={() => setDialog(null)} />
      )}
      {dialog === 'device' && (
        <FlightControllerDialog
          device={device}
          name={name}
          layout={params}
          onWritten={markExported}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'export' && (
        <ParamsExportDialog
          name={name}
          source={source}
          base={base}
          changes={changes}
          scopes={[
            {
              id: 'osd',
              label: 'OSD only',
              note: 'All OSD parameters. The rest of the aircraft stays as it is.',
              filter: isOsdParam,
            },
            {
              id: 'changes',
              label: 'Changes only',
              note: 'Only what you changed here.',
              filter: (name) => changes.has(name),
            },
            { id: 'all', label: 'Whole file', note: 'The file you opened, with your changes.' },
          ]}
          onExported={markExported}
          onClose={() => setDialog(null)}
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
