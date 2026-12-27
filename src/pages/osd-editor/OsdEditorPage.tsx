import { Redirect } from 'wouter'

import { ParamFileError, ParamStart } from '@/components/ParamStart'
import { useFlightController } from '@/hooks/useFlightController'
import { openSource, useParamFiles } from '@/hooks/useParamFiles'
import { recentLayouts } from '@/lib/ardupilot/recent'
import type { Reading } from '@/lib/device/reading'
import { checkLayout, describeLayout, deviceProblem } from '@/lib/osd/firmwares'
import { SECTIONS, startPath } from '@/lib/sections'
import { FIRMWARES } from '@/lib/symbols'

import { ConvertLayout } from './components/ConvertLayout'
import { NewLayout } from './components/NewLayout'
import { ScreenEditor } from './components/ScreenEditor'

const SECTION = SECTIONS.osd

export function OsdEditorPage() {
  const device = useFlightController()
  const files = useParamFiles({ path: SECTION.path, recent: recentLayouts, check: checkLayout })
  const { opened, isEditorAddress } = files

  const openDevice = ({ firmware, source, params, board }: Reading) => {
    const problem = deviceProblem(firmware, params)

    if (problem) {
      files.setError(problem)
    } else {
      files.show(openSource(board ?? 'Flight controller', source, { isDevice: true }))
    }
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
          onLeave={() => files.setError(null)}
        >
          {files.error && <ParamFileError error={files.error} />}
        </ScreenEditor>
      </div>
    )
  }

  return (
    <div className="min-h-svh">
      {isEditorAddress && <Redirect to={startPath(SECTION)} replace />}
      <ParamStart
        section={SECTION}
        title="Arrange your OSD"
        description="See the screens exactly as Betaflight, INAV and ArduPilot draw them in HD and analog goggles and arrange them with the mouse. Convert a layout from one firmware to another. Files stay in your browser."
        fileLabel="Choose a file or drop it here"
        fileHint="A dump or diff from the CLI of Betaflight or INAV, or parameters of ArduPilot"
        files={files}
        recent={recentLayouts}
        recentDetails={describeLayout}
        device={device}
        firmwares={FIRMWARES.map(({ id }) => id)}
        onDevice={openDevice}
      >
        <div className="grid grid-cols-2 gap-3">
          <NewLayout
            onCreate={(source) => files.show(openSource('New layout', source, { isNew: true }))}
          />
          <ConvertLayout
            device={device}
            onCreate={(name, source) => files.show(openSource(name, source, { isNew: true }))}
          />
        </div>
      </ParamStart>
    </div>
  )
}
