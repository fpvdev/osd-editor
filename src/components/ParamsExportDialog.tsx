import { DownloadIcon } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'

import { ChangeList } from '@/components/ChangeList'
import { ChoiceCards } from '@/components/ChoiceCards'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { ExportScope } from '@/lib/ardupilot/exportScopes'
import { countParams, isQGroundControl, writeParams } from '@/lib/ardupilot/file'
import type { Params } from '@/lib/ardupilot/params'
import { cleanName, download } from '@/lib/export'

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

  const files = useMemo(
    () =>
      scopes.map((scope) => {
        const text = writeParams(source, changes, scope.filter)

        return { ...scope, text, count: countParams(text) }
      }),
    [source, changes, scopes],
  )

  const file = files.find(({ id }) => id === scopeId) ?? files[0]
  const isQgc = useMemo(() => isQGroundControl(source), [source])
  const fileName = `${cleanName(name)}.${isQgc ? 'params' : 'param'}`
  const listed = [...changes].map(([param, to]) => ({ name: param, from: base.get(param), to }))

  const save = () => {
    download(new TextEncoder().encode(file.text), fileName, 'text/plain')
    onExported()
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Export parameters</DialogTitle>
          <DialogDescription>
            Load the file in {isQgc ? 'QGroundControl' : 'Mission Planner or MAVProxy'} to write it.
          </DialogDescription>
        </DialogHeader>

        <div className="-mx-4 min-h-0 space-y-4 overflow-y-auto px-4 py-1">
          <ChoiceCards
            label="What to export"
            cards={files.map(({ id, label, note, count }) => ({
              id,
              label,
              note,
              value: `${count} ${count === 1 ? 'parameter' : 'parameters'}`,
              isDisabled: count === 0,
            }))}
            selected={file.id}
            onSelect={setScopeId}
          />

          {listed.length > 0 && (
            <div className="flex max-h-56 flex-col">
              <ChangeList changes={listed} />
            </div>
          )}
          {children}
        </div>

        <DialogFooter className="sm:items-center">
          <span className="mr-auto min-w-0 truncate font-mono text-xs text-muted-foreground max-sm:hidden">
            {fileName}
          </span>
          <Button variant="outline" onClick={onClose} className="max-sm:hidden">
            Close
          </Button>
          <Button disabled={file.count === 0} onClick={save}>
            <DownloadIcon />
            Download
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
