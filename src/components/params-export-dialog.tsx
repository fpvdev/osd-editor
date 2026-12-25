import { useMemo, useState } from 'react'
import { DownloadIcon } from 'lucide-react'
import { ChangeList } from '@/components/change-list'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { isQGroundControl, parseParams, writeParams, type ExportScope } from '@/lib/ardupilot/file'
import { SCREENS, type Params } from '@/lib/ardupilot/params'
import { cleanName, download } from '@/lib/export'

const SCOPES: { id: ExportScope; label: string; note: string }[] = [
  {
    id: 'osd',
    label: 'OSD only',
    note: 'All OSD parameters. The rest of the aircraft stays as it is.',
  },
  { id: 'changes', label: 'Changes only', note: 'Only what you changed here.' },
  { id: 'all', label: 'Whole file', note: 'The file you opened, with your changes.' },
]

interface ParamsExportDialogProps {
  name: string
  source: string
  base: Params
  changes: Params
  onExported: () => void
  onClose: () => void
}

export function ParamsExportDialog(props: ParamsExportDialogProps) {
  const { name, source, base, changes, onExported, onClose } = props
  const [scope, setScope] = useState<ExportScope>('osd')
  const text = useMemo(() => writeParams(source, changes, scope), [source, changes, scope])
  const count = useMemo(() => {
    try {
      return parseParams(text).size
    } catch {
      return changes.size
    }
  }, [text, changes])
  const isQgc = useMemo(() => isQGroundControl(source), [source])
  const fileName = `${cleanName(name)}.${isQgc ? 'params' : 'param'}`
  const isEmpty = scope === 'changes' && changes.size === 0

  const added = SCREENS.filter(
    (screen) => changes.get(`OSD${screen}_ENABLE`) && !base.get(`OSD${screen}_ENABLE`),
  )
  const listed = [...changes].map(([name, to]) => ({ name, from: base.get(name), to }))

  const save = () => {
    download(new TextEncoder().encode(text), fileName, 'text/plain')
    onExported()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Export parameters</DialogTitle>
          <DialogDescription>
            Load the file in {isQgc ? 'QGroundControl' : 'Mission Planner or MAVProxy'} and write it
            to the flight controller.
          </DialogDescription>
        </DialogHeader>

        <ToggleGroup
          type="single"
          variant="outline"
          spacing={0}
          aria-label="What to export"
          value={scope}
          onValueChange={(value) => value && setScope(value as ExportScope)}
        >
          {SCOPES.map(({ id, label }) => (
            <ToggleGroupItem key={id} value={id}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-muted-foreground">{SCOPES.find(({ id }) => id === scope)?.note}</p>

        {listed.length > 0 && <ChangeList changes={listed} />}
        {added.length > 0 && (
          <p className="text-pretty text-muted-foreground">
            Screen {added.join(', ')} was off, and the flight controller shows the parameters of its
            elements only after it is on. Write the file, refresh the parameters and write the file
            again.
          </p>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button disabled={isEmpty} onClick={save}>
            <DownloadIcon />
            Download {isEmpty ? '' : `${count} parameters`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
