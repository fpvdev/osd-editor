import { CircleAlertIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { DeviceReader } from '@/components/DeviceReader'
import { FileDrop } from '@/components/FileDrop'
import { RecentList } from '@/components/RecentList'
import { StartHeader } from '@/components/StartHeader'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import type { FlightControllerState } from '@/hooks/useFlightController'
import type { ParamFiles } from '@/hooks/useParamFiles'
import type { ParamRecent, RecentFile } from '@/lib/ardupilot/recent'
import type { Reading } from '@/lib/device/reading'
import type { Section } from '@/lib/sections'
import type { Firmware } from '@/lib/symbols'

export const PARAM_FILES = '.param,.params,.parm,.txt'
export const PARAM_FILES_HINT = 'Saved by Mission Planner, QGroundControl or MAVProxy'

export function ParamFileError({ error }: { error: string }) {
  return (
    <Alert variant="destructive" className="mx-auto mb-6 max-w-xl">
      <CircleAlertIcon />
      <AlertTitle>Could not open the settings</AlertTitle>
      <AlertDescription>{error}</AlertDescription>
    </Alert>
  )
}

interface ParamStartProps {
  section: Section
  title: string
  description: string
  /** What the file is, and where it comes from. */
  fileLabel: string
  fileHint: string
  files: ParamFiles
  recent: ParamRecent
  recentDetails?: (file: RecentFile) => string[]
  device: FlightControllerState
  /** What the flight controller can run. */
  firmwares: readonly Firmware[]
  onDevice: (reading: Reading) => void
  /** Other ways to start. */
  children?: ReactNode
}

/** The start page of a tool that works with parameter files. */
export function ParamStart(props: ParamStartProps) {
  const { section, title, description, fileLabel, fileHint } = props
  const { files, recent, recentDetails, device, firmwares, onDevice, children } = props

  return (
    <>
      <StartHeader section={section} />
      <main className="mx-auto max-w-7xl px-4 py-4 sm:px-6">
        {files.error && <ParamFileError error={files.error} />}
        <div className="mx-auto max-w-xl space-y-8 py-8 sm:py-16">
          <div className="space-y-2">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            <p className="text-pretty text-muted-foreground">{description}</p>
          </div>
          <FileDrop
            accept={PARAM_FILES}
            hint={fileHint}
            className="py-12"
            onFiles={files.openFiles}
          >
            {fileLabel}
          </FileDrop>
          <div className="space-y-3">
            <DeviceReader
              device={device}
              firmwares={firmwares}
              onStart={() => files.setError(null)}
              onRead={onDevice}
            />
            {children}
          </div>
          <RecentList
            list={recent.list}
            remove={recent.remove}
            details={recentDetails}
            onOpen={files.openRecent}
          />
        </div>
      </main>
    </>
  )
}
