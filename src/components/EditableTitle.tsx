import { PencilIcon } from 'lucide-react'
import { useState } from 'react'

import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const MAX_LENGTH = 80

interface EditableTitleProps {
  title: string
  onRename: (title: string) => void
}

export function EditableTitle({ title, onRename }: EditableTitleProps) {
  const [draft, setDraft] = useState<string | null>(null)

  if (draft !== null) {
    const finish = () => {
      const name = draft.trim()

      if (name && name !== title) {
        onRename(name)
      }

      setDraft(null)
    }

    return (
      <Input
        autoFocus
        aria-label="Name"
        maxLength={MAX_LENGTH}
        value={draft}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={finish}
        onKeyDown={(event) => {
          if (event.nativeEvent.isComposing) {
            return
          }

          if (event.key === 'Enter') {
            finish()
          }

          if (event.key === 'Escape') {
            setDraft(null)
          }
        }}
        className="h-8 min-w-0 flex-1 font-medium max-sm:absolute max-sm:inset-x-4 max-sm:z-10 max-sm:w-[calc(100%-2rem)] max-sm:bg-background sm:-ml-1 sm:max-w-64 dark:max-sm:bg-background"
      />
    )
  }

  return (
    <div className="flex min-w-0 items-center gap-1">
      <h1 className="truncate text-sm font-medium" title={title}>
        {title}
      </h1>
      <Hint text="Rename">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Rename"
          className="text-muted-foreground"
          onClick={() => setDraft(title)}
        >
          <PencilIcon className="size-3.5" />
        </Button>
      </Hint>
    </div>
  )
}
