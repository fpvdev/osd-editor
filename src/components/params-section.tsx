import { Redirect } from 'wouter'
import { ParamEditor } from '@/components/param-editor'
import { ParamFileError, ParamStart } from '@/components/param-start'
import { useFlightController, type DeviceParams } from '@/hooks/use-flight-controller'
import { openSource, useParamFiles } from '@/hooks/use-param-files'
import { toSource } from '@/lib/ardupilot/device'
import { recentParams } from '@/lib/ardupilot/recent'
import { SECTIONS } from '@/lib/sections'

const { label, path } = SECTIONS.params

export function ParamsSection() {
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
