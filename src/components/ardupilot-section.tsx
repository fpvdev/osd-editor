import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CircleAlertIcon, PlusIcon, UsbIcon } from 'lucide-react'
import { Redirect, useLocation } from 'wouter'
import { ChoiceSelect } from '@/components/choice-select'
import { FileDrop } from '@/components/file-drop'
import { ProgressLine } from '@/components/progress-line'
import { RecentList } from '@/components/recent-list'
import { ScreenEditor } from '@/components/screen-editor'
import { StartHeader } from '@/components/start-header'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { canConnect, STATUS_LABELS, useFlightController } from '@/hooks/use-flight-controller'
import { useStoredChoice } from '@/hooks/use-stored-choice'
import { isDialogOpen } from '@/hooks/use-undo-keys'
import { toSource } from '@/lib/ardupilot/device'
import { ParamsError, parseParams } from '@/lib/ardupilot/file'
import { displayOf, FALLBACK_DISPLAY, GOGGLES } from '@/lib/ardupilot/goggles'
import { createSource } from '@/lib/ardupilot/layout'
import type { Params } from '@/lib/ardupilot/params'
import {
  createAutosave,
  listRecent,
  loadRecent,
  removeRecent,
  type Layout,
} from '@/lib/ardupilot/recent'
import { startHistory } from '@/lib/history'
import { SECTIONS } from '@/lib/sections'

const { label, path: START_PATH } = SECTIONS.ardupilot
const EDITOR_PATH = `${START_PATH}/edit`

const openSource = (name: string, source: string, isNew = false): Layout => ({
  name,
  source,
  isNew,
  history: startHistory<Params>(new Map()),
})

/** The usual choice for HD goggles. All of them show 50 × 18 or more with it. */
const NEW_RESOLUTION = 1

export function ArdupilotSection() {
  const [location, navigate] = useLocation()
  const [opened, setOpened] = useState<(Layout & { id: number }) | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isSaveFailed, setIsSaveFailed] = useState(false)
  const [goggles, setGoggles] = useStoredChoice('goggles', GOGGLES, 'dji')
  const device = useFlightController()
  const nextId = useRef(0)
  const autosave = useRef(createAutosave())

  const save = useCallback((layout: Layout) => {
    // The forward button of the browser opens the editor again with the last changes.
    setOpened((opened) => opened && { ...opened, ...layout })
    const current = autosave.current
    void current(layout).then((isSaved) => {
      if (current === autosave.current) setIsSaveFailed(!isSaved)
    })
  }, [])

  const show = useCallback(
    (layout: Layout, recentId?: string) => {
      const id = nextId.current++
      autosave.current = createAutosave(recentId ? { ...layout, id: recentId } : undefined)
      const isEditorOpen = window.location.hash === `#${EDITOR_PATH}`
      // The editor address redirects to the start page while there is no layout.
      flushSync(() => {
        setError(null)
        setIsSaveFailed(false)
        setOpened({ ...layout, id })
      })
      navigate(EDITOR_PATH, {
        replace: isEditorOpen,
        state: isEditorOpen ? window.history.state : { isFromStart: true },
      })
    },
    [navigate],
  )

  const openFiles = useCallback(
    async ([file]: File[]) => {
      if (!file) return
      try {
        const source = await file.text()
        parseParams(source)
        show(openSource(file.name, source))
      } catch (cause) {
        setError(cause instanceof ParamsError ? cause.message : 'The browser could not read it.')
      }
    },
    [show],
  )

  const openRecent = async (id: string) => {
    const layout = await loadRecent(id).catch(() => null)
    if (layout) show(layout, id)
    else setError('The browser could not read it.')
  }

  const openDevice = async () => {
    setError(null)
    const connected = await device.connect()
    if (!connected) return
    const { params, board } = connected
    try {
      const source = toSource(params)
      parseParams(source)
      show(openSource(board ?? 'Flight controller', source))
    } catch {
      setError(
        params.get('OSD_TYPE') === 0
          ? 'The OSD of this flight controller is off. Set OSD_TYPE to 5 for HD goggles, restart it and connect again.'
          : 'The firmware of this flight controller has no OSD.',
      )
    }
  }

  const create = () => {
    const params: Params = new Map([['OSD1_TXT_RES', NEW_RESOLUTION]])
    const { visible } = displayOf(goggles, params, 1) ?? FALLBACK_DISPLAY
    show(openSource('New layout', createSource(visible, NEW_RESOLUTION), true))
  }

  const goToStart = () => {
    setError(null)
    if (window.history.state?.isFromStart) window.history.back()
    else navigate(`${START_PATH}?`, { replace: true })
  }

  const isEditorAddress = location === EDITOR_PATH

  useEffect(() => {
    const allowDrop = (event: DragEvent) => event.preventDefault()
    const drop = (event: DragEvent) => {
      event.preventDefault()
      if (!isDialogOpen()) void openFiles([...(event.dataTransfer?.files ?? [])])
    }
    window.addEventListener('dragover', allowDrop)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', allowDrop)
      window.removeEventListener('drop', drop)
    }
  }, [openFiles])

  const notice = error && (
    <Alert variant="destructive" className="mx-auto mb-6 max-w-xl">
      <CircleAlertIcon />
      <AlertTitle>Could not open the parameters</AlertTitle>
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  )

  if (opened && isEditorAddress) {
    return (
      <div className="min-h-svh">
        <ScreenEditor
          key={opened.id}
          layout={opened}
          device={device}
          isSaveFailed={isSaveFailed}
          onChange={save}
          onRename={(name) => setOpened({ ...opened, name })}
          onHome={() => navigate('/?')}
          onSection={goToStart}
        >
          {notice}
        </ScreenEditor>
      </div>
    )
  }

  return (
    <div className="min-h-svh">
      {isEditorAddress && <Redirect to={`${START_PATH}?`} replace />}
      <StartHeader section={label} />
      <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        {notice}
        <div className="mx-auto max-w-xl space-y-8 py-8 sm:py-16">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">Edit ArduPilot OSD screens</h1>
            <p className="text-pretty text-muted-foreground">
              See the screens exactly as ArduPilot draws them in HD goggles and arrange them with
              the mouse. Files stay in your browser.
            </p>
          </div>
          <FileDrop
            accept=".param,.params,.parm,.txt"
            hint="Saved by Mission Planner, QGroundControl or MAVProxy"
            className="py-12"
            onFiles={openFiles}
          >
            Choose a parameter file or drop it here
          </FileDrop>
          <div className="space-y-3">
            {device.status === 'off' || device.status === 'ready' ? (
              <Button
                variant="outline"
                size="lg"
                className="w-full"
                disabled={!canConnect()}
                onClick={() => void openDevice()}
              >
                <UsbIcon />
                Read from a flight controller
              </Button>
            ) : (
              <div className="flex items-end gap-4">
                <div className="flex-1">
                  <ProgressLine label={STATUS_LABELS[device.status]} value={device.progress} />
                </div>
                <Button variant="outline" size="sm" onClick={device.cancel}>
                  Cancel
                </Button>
              </div>
            )}
            {device.error && <p className="text-sm text-pretty text-destructive">{device.error}</p>}
            {!canConnect() && (
              <p className="text-sm text-pretty text-muted-foreground">
                This browser cannot use USB. Open the page in Chrome, Edge or Firefox on a computer.
              </p>
            )}
          </div>
          <RecentList list={listRecent} remove={removeRecent} onOpen={openRecent} />
          <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
            <p className="text-sm text-muted-foreground">No file to start from?</p>
            <div className="flex flex-wrap items-center gap-3">
              <ChoiceSelect
                label="Goggles"
                options={GOGGLES}
                value={goggles}
                onChange={setGoggles}
              />
              <Button onClick={create}>
                <PlusIcon />
                Create a layout
              </Button>
            </div>
          </div>
        </div>
      </main>
    </div>
  )
}
