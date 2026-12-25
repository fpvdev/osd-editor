import { useState } from 'react'
import { PlusIcon } from 'lucide-react'
import { FontSource } from '@/components/font-source'
import { NewFontDialog } from '@/components/new-font-dialog'
import { Button } from '@/components/ui/button'
import type { LoadedFont } from '@/lib/font/load'

interface OpenFontProps {
  disabled: boolean
  onFiles: (files: File[]) => void
  onUrl: (url: string) => void
  onRecent: (id: string) => void
  onCreate: (font: LoadedFont) => void
}

export function OpenFont({ onCreate, ...source }: OpenFontProps) {
  const [isCreating, setIsCreating] = useState(false)
  return (
    <div className="mx-auto max-w-xl space-y-8 py-8 sm:py-16">
      <div className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Edit an OSD font</h1>
        <p className="text-pretty text-muted-foreground">
          For Walksnail Avatar, HDZero and wtfos goggles with Betaflight, INAV or ArduPilot. Files
          stay in your browser.
        </p>
      </div>
      <FontSource {...source} />
      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
        <p className="text-sm text-muted-foreground">No font to start from?</p>
        <Button onClick={() => setIsCreating(true)}>
          <PlusIcon />
          Create a font
        </Button>
      </div>
      {isCreating && <NewFontDialog onCreate={onCreate} onClose={() => setIsCreating(false)} />}
    </div>
  )
}
