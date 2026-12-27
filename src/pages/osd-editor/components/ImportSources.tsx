import { useState } from 'react'

import { DeviceReader } from '@/components/DeviceReader'
import { FileDrop } from '@/components/FileDrop'
import { PARAM_FILES } from '@/components/ParamStart'
import { RecentList } from '@/components/RecentList'
import { DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { FlightControllerState } from '@/hooks/useFlightController'
import { ParamsError } from '@/lib/ardupilot/file'
import { recentLayouts } from '@/lib/ardupilot/recent'
import type { Reading } from '@/lib/device/reading'
import { checkLayout, createModel, describeLayout, deviceProblem } from '@/lib/osd/firmwares'
import { filledScreens, type ImportSource } from '@/lib/osd/importScreens'
import { FIRMWARES } from '@/lib/symbols'
import type { Values } from '@/lib/values'

/** Throws when there is nothing to import. */
function readLayout(name: string, source: string, changes?: Values): ImportSource {
  checkLayout(source)
  const model = createModel(source)
  const layout = {
    name,
    model,
    values: new Map([...model.format.parse(source), ...(changes ?? [])]),
  }

  if (filledScreens(layout).length === 0) {
    throw new ParamsError('All screens of this layout are empty.')
  }

  return layout
}

interface ImportSourcesProps {
  device: FlightControllerState
  title: string
  description: string
  onChoose: (source: ImportSource) => void
}

/** Chooses the layout that screens are taken from. */
export function ImportSources(props: ImportSourcesProps) {
  const { device, title, description, onChoose } = props
  const [error, setError] = useState<string | null>(null)

  const attempt = async (read: () => Promise<ImportSource>) => {
    try {
      onChoose(await read())
    } catch (cause) {
      setError(cause instanceof ParamsError ? cause.message : 'The browser could not read it.')
    }
  }

  const openFile = ([file]: File[]) => {
    if (file) {
      void attempt(async () => readLayout(file.name, await file.text()))
    }
  }

  const openRecent = (id: string) =>
    void attempt(async () => {
      const { name, source, history } = (await recentLayouts.load(id))!

      return readLayout(name, source, history.present)
    })

  const openDevice = ({ firmware, board, source, params }: Reading) =>
    void attempt(async () => {
      const problem = deviceProblem(firmware, params)

      if (problem) {
        throw new ParamsError(problem)
      }

      return readLayout(board ?? 'Flight controller', source)
    })

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {error && <p className="text-pretty text-destructive">{error}</p>}
      <FileDrop
        accept={PARAM_FILES}
        hint="A dump or diff from the CLI, or parameters of ArduPilot"
        onFiles={openFile}
      >
        Choose a file or drop it here
      </FileDrop>
      <DeviceReader
        device={device}
        firmwares={FIRMWARES.map(({ id }) => id)}
        onStart={() => setError(null)}
        onRead={openDevice}
      />
      <RecentList list={recentLayouts.list} details={describeLayout} onOpen={openRecent} />
    </>
  )
}
