import { PlusIcon } from 'lucide-react'
import { Redirect } from 'wouter'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { ParamFileError, ParamStart } from '@/components/ParamStart'
import { Button } from '@/components/ui/button'
import { useFlightController, type DeviceParams } from '@/hooks/useFlightController'
import { openSource, useParamFiles } from '@/hooks/useParamFiles'
import { toSource } from '@/lib/ardupilot/device'
import { checkScreens } from '@/lib/ardupilot/file'
import { displayOf, FALLBACK_DISPLAY, GOGGLES } from '@/lib/ardupilot/goggles'
import { createSource } from '@/lib/ardupilot/layout'
import type { Params } from '@/lib/ardupilot/params'
import { recentLayouts } from '@/lib/ardupilot/recent'
import { SECTIONS } from '@/lib/sections'

import { ScreenEditor } from './components/ScreenEditor'
import { useStoredChoice } from './hooks/useStoredChoice'

const { label, path } = SECTIONS.ardupilot

/** The usual choice for HD goggles. All of them show 50 × 18 or more with it. */
const NEW_RESOLUTION = 1

export function OsdEditorPage() {
  const [goggles, setGoggles] = useStoredChoice('goggles', GOGGLES, 'dji')
  const device = useFlightController()
  const files = useParamFiles({ startPath: path, recent: recentLayouts, check: checkScreens })
  const { opened, isEditorAddress } = files

  const openDevice = ({ params, board }: DeviceParams) => {
    try {
      checkScreens(params)
      files.show(openSource(board ?? 'Flight controller', toSource(params), { isDevice: true }))
    } catch {
      files.setError(
        params.get('OSD_TYPE') === 0
          ? 'The OSD of this flight controller is off. Set OSD_TYPE to 5 for HD goggles, restart it and connect again.'
          : 'The firmware of this flight controller has no OSD.',
      )
    }
  }

  const create = () => {
    const params: Params = new Map([['OSD1_TXT_RES', NEW_RESOLUTION]])
    const { visible } = displayOf(goggles, params, 1) ?? FALLBACK_DISPLAY

    files.show(openSource('New layout', createSource(visible, NEW_RESOLUTION), { isNew: true }))
  }

  if (opened && isEditorAddress) {
    return (
      <div className="min-h-svh">
        <ScreenEditor
          key={opened.id}
          layout={opened}
          device={device}
          isSaveFailed={files.isSaveFailed}
          onChange={files.save}
          onRename={files.rename}
          onHome={files.goHome}
          onSection={files.goToStart}
        >
          {files.error && <ParamFileError error={files.error} />}
        </ScreenEditor>
      </div>
    )
  }

  return (
    <div className="min-h-svh">
      {isEditorAddress && <Redirect to={`${path}?`} replace />}
      <ParamStart
        section={label}
        title="Edit ArduPilot OSD screens"
        description="See the screens exactly as ArduPilot draws them in HD goggles and arrange them with the mouse. Files stay in your browser."
        files={files}
        recent={recentLayouts}
        device={device}
        onDevice={openDevice}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
          <p className="text-sm text-muted-foreground">No file to start from?</p>
          <div className="flex flex-wrap items-center gap-3">
            <ChoiceSelect label="Goggles" options={GOGGLES} value={goggles} onChange={setGoggles} />
            <Button onClick={create}>
              <PlusIcon />
              Create a layout
            </Button>
          </div>
        </div>
      </ParamStart>
    </div>
  )
}
