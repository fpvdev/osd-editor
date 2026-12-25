import { useMemo, useState, type ReactNode } from 'react'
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
import { countParams, isQGroundControl, writeParams } from '@/lib/ardupilot/file'
import type { Params } from '@/lib/ardupilot/params'
import { cleanName, download } from '@/lib/export'

export interface ExportScope {
  id: string
  label: string
  note: string
  /** Without it the whole file is written. */
  filter?: (name: string) => boolean
}

interface ParamsExportDialogProps {
  name: string
  source: string
  base: Params
  changes: Params
  scopes: ExportScope[]
  /** Shown under the list of changes. */
  children?: ReactNode
  onExported: () => void
  onClose: () => void
}

export function ParamsExportDialog(props: ParamsExportDialogProps) {
  const { name, source, base, changes, scopes, children, onExported, onClose } = props
  const [scopeId, setScopeId] = useState(scopes[0].id)
  const scope = scopes.find(({ id }) => id === scopeId) ?? scopes[0]
  const text = useMemo(() => writeParams(source, changes, scope.filter), [source, changes, scope])
  const count = useMemo(() => countParams(text), [text])
  const isQgc = useMemo(() => isQGroundControl(source), [source])
  const fileName = `${cleanName(name)}.${isQgc ? 'params' : 'param'}`
  const isEmpty = count === 0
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
          value={scope.id}
          onValueChange={(value) => value && setScopeId(value)}
        >
          {scopes.map(({ id, label }) => (
            <ToggleGroupItem key={id} value={id}>
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <p className="text-muted-foreground">{scope.note}</p>

        {listed.length > 0 && <ChangeList changes={listed} />}
        {children}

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
