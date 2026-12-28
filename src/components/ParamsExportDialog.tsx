import { CheckIcon, CopyIcon, DownloadIcon } from 'lucide-react'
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
import { download } from '@/lib/download'
import { cleanName } from '@/lib/export'
import type { ExportScope } from '@/lib/osd/exportScopes'
import type { FileGuide, ValueFormat, Values } from '@/lib/values'

const plain = (name: string, value: number) => ({ name, value: String(value) })

interface ParamsExportDialogProps {
  name: string
  source: string
  base: Values
  changes: Values
  scopes: ExportScope[]
  format: ValueFormat
  guide: FileGuide
  /** Makes a change readable. */
  describe?: (name: string, value: number) => { name: string; value: string }
  /** Shown under the list of changes. */
  children?: ReactNode
  onExported: () => void
  onClose: () => void
}

export function ParamsExportDialog(props: ParamsExportDialogProps) {
  const { name, source, base, changes, scopes, format, guide, children } = props
  const { describe = plain, onExported, onClose } = props
  const { extension, unit, isPasted } = guide
  const [isCopied, setIsCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [scopeId, setScopeId] = useState(scopes[0].id)

  const files = useMemo(
    () =>
      scopes.map((scope) => {
        const text = format.write(source, changes, scope.filter)

        return { ...scope, text, count: format.count(text) }
      }),
    [format, source, changes, scopes],
  )

  const file = files.find(({ id }) => id === scopeId) ?? files[0]
  const fileName = `${cleanName(name)}.${extension}`

  const listed = [...changes].map(([changed, to]) => {
    const from = base.get(changed)
    const { name: label, value } = describe(changed, to)

    return {
      name: label,
      from: from === undefined ? undefined : describe(changed, from).value,
      to: value,
    }
  })

  const save = () => {
    download(new TextEncoder().encode(file.text), fileName, 'text/plain')
    onExported()
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(file.text)
      setIsCopied(true)
      onExported()
    } catch {
      setError('Could not copy. Download the file and copy the text from it.')
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Export {unit}s</DialogTitle>
          <DialogDescription>{guide.text}</DialogDescription>
        </DialogHeader>

        <div className="-mx-4 min-h-0 space-y-4 overflow-y-auto px-4 py-1">
          <ChoiceCards
            label="What to export"
            cards={files.map(({ id, label, note, count }) => ({
              id,
              label,
              note,
              value: `${count} ${count === 1 ? unit : `${unit}s`}`,
              isDisabled: count === 0,
            }))}
            selected={file.id}
            onSelect={(id) => {
              setScopeId(id)
              setIsCopied(false)
            }}
          />

          {listed.length > 0 && (
            <div className="flex max-h-56 flex-col">
              <ChangeList changes={listed} />
            </div>
          )}
          {children}
          {error && <p className="text-destructive">{error}</p>}
        </div>

        <DialogFooter className="sm:items-center">
          <span className="mr-auto min-w-0 truncate font-mono text-xs text-muted-foreground max-sm:hidden">
            {fileName}
          </span>
          <Button variant="outline" onClick={onClose} className="max-sm:hidden">
            Close
          </Button>
          <Button
            variant={isPasted ? 'outline' : 'default'}
            disabled={file.count === 0}
            onClick={save}
          >
            <DownloadIcon />
            Download
          </Button>
          {isPasted && (
            <Button disabled={file.count === 0} onClick={() => void copy()}>
              {isCopied ? <CheckIcon /> : <CopyIcon />}
              {isCopied ? 'Copied' : 'Copy'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
