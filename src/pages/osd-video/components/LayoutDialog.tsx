import { ScrollTextIcon } from 'lucide-react'
import { useCallback, useState } from 'react'

import { FileDrop } from '@/components/FileDrop'
import { PARAM_FILES } from '@/components/ParamStart'
import { RecentList } from '@/components/RecentList'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { FlightLog } from '@/lib/log/flightLog'
import { detectFirmware } from '@/lib/osd/detectFirmware'
import { checkLayout, describeLayout } from '@/lib/osd/firmwares'
import { openSource, recentLayouts, type ParamFile } from '@/lib/paramFiles'
import { firmwareLabel, type Firmware } from '@/lib/symbols'
import { ParamsError, readingProblem } from '@/lib/values'

import type { SavedLayout } from '../hooks/useOpenedLayout'

import { SaveLayout } from './SaveLayout'

/** Only a layout of the same firmware can show the data of the log. */
const listLayouts = async (firmware: Firmware) =>
  (await recentLayouts.list()).filter(({ source }) => detectFirmware(source) === firmware)

async function readFile(file: File, firmware: Firmware): Promise<ParamFile> {
  const source = await file.text()

  if (detectFirmware(source) !== firmware) {
    throw new ParamsError(
      `This layout is not for ${firmwareLabel(firmware)}. Convert it in OSD Editor, and it will be in the list.`,
    )
  }

  checkLayout(source)

  return openSource(file.name, source)
}

/** The list can be old, as layouts are also removed in OSD Editor and in other tabs. */
async function loadLayout(id: string) {
  const layout = await recentLayouts.load(id)

  if (!layout) {
    throw new ParamsError('This layout has been removed. Choose another one.')
  }

  return layout
}

interface LayoutDialogProps {
  flight: FlightLog
  logName: string
  /** The current layout. */
  text: string
  saved: SavedLayout
  onSave: (saved: SavedLayout) => void
  /** Null brings back the first layout. */
  onChoose: (layout: ParamFile | null, recentId: string | null) => void
  onClose: () => void
}

export function LayoutDialog(props: LayoutDialogProps) {
  const { flight, logName, text, saved, onSave, onChoose, onClose } = props
  const isChanged = text !== saved.text
  const { firmware } = flight
  const label = firmwareLabel(firmware)
  const hasLayout = flight.layout !== null
  const [error, setError] = useState<string | null>(null)
  const list = useCallback(() => listLayouts(firmware), [firmware])

  const attempt = async (read: () => Promise<ParamFile | null>, recentId: string | null = null) => {
    try {
      onChoose(await read(), recentId)
      onClose()
    } catch (cause) {
      setError(readingProblem(cause))
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Layout of the OSD</DialogTitle>
          <DialogDescription>
            {hasLayout
              ? 'The video shows the layout that you flew with. Choose another one or change the elements over the video.'
              : `${label} does not write the layout to the log. Open the one that you flew with, or change the standard one over the video.`}{' '}
            Now: {saved.name}
            {isChanged && ', not saved'}
          </DialogDescription>
        </DialogHeader>
        {error && <p className="text-pretty text-destructive">{error}</p>}
        {isChanged && <SaveLayout saved={saved} text={text} onSave={onSave} />}
        <Button
          variant="outline"
          className="h-auto justify-start gap-3 py-3 text-left"
          onClick={() => void attempt(async () => null)}
        >
          <ScrollTextIcon className="size-5 text-primary" />
          <span className="min-w-0">
            <span className="block">{hasLayout ? 'Layout from the log' : 'Standard layout'}</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {hasLayout ? logName : 'A few usual elements'}
            </span>
          </span>
        </Button>
        <FileDrop
          accept={PARAM_FILES}
          hint={
            firmware === 'ardupilot'
              ? 'Parameters of ArduPilot'
              : `Dump or diff from the CLI of ${label}`
          }
          onFiles={([file]) => file && void attempt(() => readFile(file, firmware))}
        >
          Choose a file or drop it here
        </FileDrop>
        <RecentList
          key={saved.id}
          list={list}
          details={describeLayout}
          onOpen={(id) => void attempt(() => loadLayout(id), id)}
        />
      </DialogContent>
    </Dialog>
  )
}
