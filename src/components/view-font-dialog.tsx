import { useState } from 'react'
import { FontChoiceDialog } from '@/components/font-choice-dialog'
import { FontSource } from '@/components/font-source'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useFontChoice } from '@/hooks/use-font-choice'
import { loadFiles, loadUrl, type LoadedFont } from '@/lib/font/load'
import { loadRecent } from '@/lib/font/recent'
import { FontError } from '@/lib/font/types'

interface ViewFontDialogProps {
  /** Null while the default font is used. */
  current: string | null
  onChoose: (font: LoadedFont | null) => void
  onClose: () => void
}

export function ViewFontDialog({ current, onChoose, onClose }: ViewFontDialogProps) {
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const { choose, fonts, answer } = useFontChoice()

  const load = async (source: Promise<LoadedFont | null>) => {
    setIsLoading(true)
    setError(null)
    try {
      const font = await source
      if (font) {
        onChoose(font)
        onClose()
      }
    } catch (cause) {
      setError(cause instanceof FontError ? cause.message : 'The file is damaged or not a font.')
    }
    setIsLoading(false)
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Font of the preview</DialogTitle>
          <DialogDescription>
            Choose the font from your goggles to see the screens with it. It does not change the
            parameters.
          </DialogDescription>
        </DialogHeader>
        {error && <p className="text-destructive">{error}</p>}
        <FontSource
          disabled={isLoading}
          onFiles={(files) => files.length > 0 && load(loadFiles(files, choose))}
          onUrl={(url) => load(loadUrl(url, choose))}
          onRecent={(id) => load(loadRecent(id))}
        />
        <FontChoiceDialog fonts={fonts} onAnswer={answer} />
        <DialogFooter className="items-center">
          <p className="mr-auto min-w-0 truncate text-muted-foreground">
            {current ? `Now: ${current}` : 'Now: default font'}
          </p>
          {current && (
            <Button
              variant="outline"
              onClick={() => {
                onChoose(null)
                onClose()
              }}
            >
              Use the default font
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
