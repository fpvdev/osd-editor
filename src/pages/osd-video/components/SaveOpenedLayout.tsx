import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { withoutExtension } from '@/lib/fileName'
import { recentLayouts, type ParamFile } from '@/lib/paramFiles'

interface SaveOpenedLayoutProps {
  /** A file that was just opened. */
  layout: ParamFile
  onSave: (layout: ParamFile, recentId: string) => void
  onSkip: () => void
}

/** Offers to keep the layout, so that its file is not needed for the next video. */
export function SaveOpenedLayout({ layout, onSave, onSkip }: SaveOpenedLayoutProps) {
  const [draft, setDraft] = useState(() => withoutExtension(layout.name))
  const [hasFailed, setHasFailed] = useState(false)
  const name = draft.trim()

  const save = async () => {
    // Old files leave the recent list on their own, but not what was saved on purpose.
    const named = { ...layout, name, isNew: true }
    const id = await recentLayouts.add(named)

    if (id === null) {
      setHasFailed(true)
    } else {
      onSave(named, id)
    }
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <DialogHeader>
        <DialogTitle>Save this layout?</DialogTitle>
        <DialogDescription>
          It will be in the recent list here and in OSD Editor, so you can choose it for the next
          video without the file.
        </DialogDescription>
      </DialogHeader>
      <Input
        autoFocus
        aria-label="Name of the layout"
        autoComplete="off"
        value={draft}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
      />
      {hasFailed && <p className="text-destructive">The browser could not save it.</p>}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onSkip}>
          Use without saving
        </Button>
        <Button type="submit" disabled={name === ''}>
          Save
        </Button>
      </DialogFooter>
    </form>
  )
}
