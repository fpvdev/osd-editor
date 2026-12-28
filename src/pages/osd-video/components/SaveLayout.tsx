import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { recentLayouts } from '@/lib/ardupilot/recent'
import { startHistory } from '@/lib/history'

import type { SavedLayout } from '../hooks/useOpenedLayout'

interface SaveLayoutProps {
  /** The layout that was opened or saved last. */
  saved: SavedLayout
  text: string
  onSave: (saved: SavedLayout) => void
}

/** Puts the changed layout into the recent list. */
export function SaveLayout({ saved, text, onSave }: SaveLayoutProps) {
  const [draft, setDraft] = useState(() => saved.name.replace(/\.\w+$/, ''))
  const [hasFailed, setHasFailed] = useState(false)
  const name = draft.trim()
  const replaced = saved.name === name ? saved.id : null

  const save = async () => {
    const id = await recentLayouts.add({
      name,
      source: text,
      isNew: true,
      history: startHistory(new Map()),
    })

    setHasFailed(id === null)

    if (id === null) {
      return
    }

    if (replaced && replaced !== id) {
      await recentLayouts.remove(replaced)
    }

    onSave({ id, name, text })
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
          {replaced ? 'Replace' : 'Save'}
        </Button>
      </div>
      {hasFailed ? (
        <p className="text-xs text-destructive">The browser could not save it.</p>
      ) : (
        <p className="text-xs text-muted-foreground">
          It will be in the recent list here and in OSD Editor.
        </p>
      )}
    </form>
  )
}
