import { CheckIcon, CopyIcon } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'

/** A text that the user puts into the description of a published video. */
export function CreditNote({ credit }: { credit: string }) {
  const [isCopied, setIsCopied] = useState(false)
  const [hasFailed, setHasFailed] = useState(false)

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(credit)
      setIsCopied(true)
      setHasFailed(false)
    } catch {
      setHasFailed(true)
    }
  }

  return (
    <div className="space-y-2 rounded-lg border p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Add to the video description</h3>
        <Button variant="outline" size="sm" onClick={copy}>
          {isCopied ? <CheckIcon /> : <CopyIcon />}
          {isCopied ? 'Copied' : 'Copy'}
        </Button>
      </div>
      <p className="text-xs wrap-anywhere whitespace-pre-line text-muted-foreground select-text">
        {credit}
      </p>
      {hasFailed && (
        <p className="text-xs text-destructive">Could not copy. Select the text and copy it.</p>
      )}
    </div>
  )
}
