import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { ArchivedFont } from '@/lib/font/archive'
import { FHD_TILE } from '@/lib/font/types'

interface FontChoiceDialogProps {
  fonts: ArchivedFont[] | null
  onAnswer: (font: ArchivedFont | null) => void
}

export function FontChoiceDialog({ fonts, onAnswer }: FontChoiceDialogProps) {
  if (!fonts) {
    return null
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onAnswer(null)}>
      <DialogContent className="flex max-h-[calc(100svh-2rem)] flex-col">
        <DialogHeader>
          <DialogTitle>Choose a font</DialogTitle>
          <DialogDescription>This archive has {fonts.length} fonts.</DialogDescription>
        </DialogHeader>
        <ul className="-m-1 min-h-0 space-y-2 overflow-y-auto p-1">
          {fonts.map((font) => (
            <li key={`${font.archive}/${font.folder}/${font.name}`}>
              <Button
                variant="outline"
                className="h-auto w-full justify-between gap-3 px-3 py-2 text-left"
                onClick={() => onAnswer(font)}
              >
                <span className="min-w-0">
                  <span className="block truncate">{font.name}</span>
                  {font.folder && (
                    <span className="block truncate text-xs font-normal text-muted-foreground">
                      {font.folder}
                    </span>
                  )}
                </span>
                <span className="text-xs font-normal text-muted-foreground">
                  {font.tile === FHD_TILE ? '1080p' : '720p'}
                </span>
              </Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  )
}
