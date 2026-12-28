import { ScrollTextIcon } from 'lucide-react'
import { useState } from 'react'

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
import { ParamsError } from '@/lib/ardupilot/file'
import { recentLayouts, type ParamFile } from '@/lib/ardupilot/recent'
import { startHistory } from '@/lib/history'
import { detectFirmware } from '@/lib/osd/detectFirmware'
import { checkLayout, describeLayout } from '@/lib/osd/firmwares'

import type { SavedLayout } from '../hooks/useOpenedLayout'

import { SaveLayout } from './SaveLayout'

/** The log has the flight data of ArduPilot, and only its layouts can show them. */
const listLayouts = async () =>
  (await recentLayouts.list()).filter(({ source }) => detectFirmware(source) === 'ardupilot')

async function readFile(file: File): Promise<ParamFile> {
  const source = await file.text()

  if (detectFirmware(source) !== 'ardupilot') {
    throw new ParamsError(
      'This layout is not for ArduPilot. Convert it in OSD Editor, and it will be in the list.',
    )
  }

  checkLayout(source)

  return { name: file.name, source, isNew: false, history: startHistory(new Map()) }
}

interface LayoutDialogProps {
  logName: string
  /** The current layout. */
  text: string
  saved: SavedLayout
  onSave: (saved: SavedLayout) => void
  /** Null brings back the layout of the log. */
  onChoose: (layout: ParamFile | null, recentId: string | null) => void
  onClose: () => void
}

export function LayoutDialog(props: LayoutDialogProps) {
  const { logName, text, saved, onSave, onChoose, onClose } = props
  const isChanged = text !== saved.text
  const [error, setError] = useState<string | null>(null)

  const attempt = async (read: () => Promise<ParamFile | null>, recentId: string | null = null) => {
    try {
      onChoose(await read(), recentId)
      onClose()
    } catch (cause) {
      setError(cause instanceof ParamsError ? cause.message : 'The browser could not read it.')
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Layout of the OSD</DialogTitle>
          <DialogDescription>
            The video shows the layout that you flew with. Choose another one or change the elements
            over the video. Now: {saved.name}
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
            <span className="block">Layout from the log</span>
            <span className="block truncate text-xs font-normal text-muted-foreground">
              {logName}
            </span>
          </span>
        </Button>
        <FileDrop
          accept={PARAM_FILES}
          hint="Parameters of ArduPilot"
          onFiles={([file]) => file && void attempt(() => readFile(file))}
        >
          Choose a file or drop it here
        </FileDrop>
        <RecentList
          key={saved.id}
          list={listLayouts}
          details={describeLayout}
          onOpen={(id) => void attempt(() => recentLayouts.load(id), id)}
        />
      </DialogContent>
    </Dialog>
  )
}
