import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { withoutExtension } from '@/lib/fileName'
import { openSource, recentLayouts } from '@/lib/paramFiles'

import type { LayoutContent, SavedLayout } from '../hooks/useOpenedLayout'

interface SaveLayoutProps {
  /** The layout that was opened or saved last. */
  saved: SavedLayout
  content: LayoutContent
  onSave: (saved: SavedLayout, replacedId: string | null) => void
}

/** Puts the changed layout into the recent list. */
export function SaveLayout({ saved, content, onSave }: SaveLayoutProps) {
  const [draft, setDraft] = useState(saved.id ? saved.name : withoutExtension(saved.name))
  const [hasFailed, setHasFailed] = useState(false)
  const name = draft.trim()
  const replaced = saved.name === name ? saved.id : null

  const save = async () => {
    const id = await recentLayouts.add(
      openSource(name, content.source, { isNew: true, custom: content.custom }),
    )

    setHasFailed(id === null)

    if (id === null) {
      return
    }

    if (replaced && replaced !== id) {
      await recentLayouts.remove(replaced)
    }

    onSave({ id, name, content }, replaced)
  }

  return (
    <form
      className="space-y-2 rounded-lg border border-primary/50 bg-primary/5 p-3"
      onSubmit={(event) => {
        event.preventDefault()
        void save()
      }}
    >
      <p className="font-medium">Save the current layout</p>
      <div className="flex gap-2">
        <Input
          aria-label="Name of the layout"
          autoComplete="off"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button type="submit" disabled={name === ''}>
          {replaced ? 'Update' : 'Save'}
        </Button>
      </div>
      {hasFailed ? (
        <p className="text-xs text-destructive">The browser could not save it.</p>
      ) : (
        <p className="text-xs text-muted-foreground">
          {replaced
            ? 'Change the name to keep the old layout too.'
            : 'It will be in the recent list here and in OSD Editor.'}
        </p>
      )}
    </form>
  )
}
