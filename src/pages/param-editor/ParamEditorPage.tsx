import { Redirect } from 'wouter'

import { ParamFileError, ParamStart } from '@/components/ParamStart'
import { useFlightController, type DeviceParams } from '@/hooks/useFlightController'
import { openSource, useParamFiles } from '@/hooks/useParamFiles'
import { toSource } from '@/lib/ardupilot/device'
import { recentParams } from '@/lib/ardupilot/recent'
import { SECTIONS } from '@/lib/sections'

import { ParamEditor } from './components/ParamEditor'

const { label, path } = SECTIONS.params

export function ParamEditorPage() {
  const device = useFlightController()
  const files = useParamFiles({ startPath: path, recent: recentParams })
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
        onHome={files.goHome}
        onSection={files.goToStart}
      >
        {files.error && <ParamFileError error={files.error} />}
      </ParamEditor>
    )
  }

  return (
    <div className="min-h-svh">
      {isEditorAddress && <Redirect to={`${path}?`} replace />}
      <ParamStart
        section={label}
        title="Edit ArduPilot parameters"
        description="Find any parameter by its name or description, compare files and flight controllers, and write only what you changed. Files stay in your browser."
        files={files}
        recent={recentParams}
        device={device}
        onDevice={openDevice}
      />
    </div>
  )
}
