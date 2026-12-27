import { Redirect } from 'wouter'

import { ParamFileError, ParamStart } from '@/components/ParamStart'
import { useFlightController } from '@/hooks/useFlightController'
import { openSource, useParamFiles } from '@/hooks/useParamFiles'
import { recentLayouts, type RecentFile } from '@/lib/ardupilot/recent'
import type { Reading } from '@/lib/device/reading'
import { checkLayout, describeLayout, hasOsd } from '@/lib/osd/firmwares'
import { SECTIONS, startPath } from '@/lib/sections'
import { FIRMWARES } from '@/lib/symbols'

import { NewLayout } from './components/NewLayout'
import { ScreenEditor } from './components/ScreenEditor'

const SECTION = SECTIONS.osd

const recentDetails = ({ source, changes }: RecentFile) => describeLayout(source, changes)

export function OsdEditorPage() {
  const device = useFlightController()
  const files = useParamFiles({ path: SECTION.path, recent: recentLayouts, check: checkLayout })
  const { opened, isEditorAddress } = files

  const openDevice = ({ firmware, source, params, board }: Reading) => {
    if (hasOsd(firmware, params)) {
      files.show(openSource(board ?? 'Flight controller', source, { isDevice: true }))
    } else {
      files.setError(
        params.get('OSD_TYPE') === 0
          ? 'The OSD of this flight controller is off. Set OSD_TYPE to 5 for HD goggles or to 1 for analog video, restart it and connect again.'
          : 'The firmware of this flight controller has no OSD.',
      )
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
        description="See the screens exactly as Betaflight, INAV and ArduPilot draw them in HD and analog goggles and arrange them with the mouse. Files stay in your browser."
        fileLabel="Choose a file or drop it here"
        fileHint="A dump or diff from the CLI of Betaflight or INAV, or parameters of ArduPilot"
        files={files}
        recent={recentLayouts}
        recentDetails={recentDetails}
        device={device}
        firmwares={FIRMWARES.map(({ id }) => id)}
        onDevice={openDevice}
      >
        <NewLayout
          onCreate={(source) => files.show(openSource('New layout', source, { isNew: true }))}
        />
      </ParamStart>
    </div>
  )
}
