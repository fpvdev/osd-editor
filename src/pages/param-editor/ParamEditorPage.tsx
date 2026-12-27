import { Redirect } from 'wouter'

import { PARAM_FILES_HINT, ParamFileError, ParamStart } from '@/components/ParamStart'
import { useFlightController, type DeviceParams } from '@/hooks/useFlightController'
import { openSource, useParamFiles } from '@/hooks/useParamFiles'
import { toSource } from '@/lib/ardupilot/device'
import { parseParams } from '@/lib/ardupilot/file'
import { recentParams } from '@/lib/ardupilot/recent'
import { SECTIONS, startPath } from '@/lib/sections'

import { ParamEditor } from './components/ParamEditor'

const SECTION = SECTIONS.params

export function ParamEditorPage() {
  const device = useFlightController()
  const files = useParamFiles({ path: SECTION.path, recent: recentParams, check: parseParams })
  const { opened, isEditorAddress } = files

  const openDevice = ({ params, defaults, board }: DeviceParams) =>
    files.show(
      openSource(board ?? 'Flight controller', toSource(params), { isDevice: true, defaults }),
    )

  if (opened && isEditorAddress) {
    return (
      <ParamEditor
        key={opened.id}
        file={opened}
        device={device}
        isSaveFailed={files.isSaveFailed}
        onChange={files.save}
        onRename={files.rename}
        onLeave={() => files.setError(null)}
      >
        {files.error && <ParamFileError error={files.error} />}
      </ParamEditor>
    )
  }

  return (
    <div className="min-h-svh">
      {isEditorAddress && <Redirect to={startPath(SECTION)} replace />}
      <ParamStart
        section={SECTION}
        title="Edit ArduPilot parameters"
        description="Find any parameter by its name or description, compare files and flight controllers, and write only what you changed. Files stay in your browser."
        fileLabel="Choose a parameter file or drop it here"
        fileHint={PARAM_FILES_HINT}
        files={files}
        recent={recentParams}
        device={device}
        onDevice={openDevice}
      />
    </div>
  )
}
