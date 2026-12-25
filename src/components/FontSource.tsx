import { useState, type FormEvent } from 'react'

import { FileDrop } from '@/components/FileDrop'
import { RecentFonts } from '@/components/RecentFonts'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

interface FontSourceProps {
  disabled: boolean
  onFiles: (files: File[]) => void
  onUrl: (url: string) => void
  onRecent: (id: string) => void
}

export function FontSource({ disabled, onFiles, onUrl, onRecent }: FontSourceProps) {
  const [url, setUrl] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()

    if (url.trim()) {
      onUrl(url)
    }
  }

  return (
    <div className="space-y-8">
      <FileDrop
        multiple
        disabled={disabled}
        accept=".png,.bmp,.bin,.zip"
        hint="PNG, BMP, BIN or ZIP"
        className="py-12"
        onFiles={onFiles}
      >
        Choose a font file or drop it here
      </FileDrop>

      <form onSubmit={submit} className="space-y-2">
        <label htmlFor="font-url" className="text-sm font-medium">
          Open from a link
        </label>
        <div className="mt-2 flex gap-2">
          <Input
            id="font-url"
            inputMode="url"
            autoComplete="off"
            placeholder="https://github.com/…/font_btfl_hd.png"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
          <Button type="submit" variant="secondary" disabled={disabled || !url.trim()}>
            Open
          </Button>
        </div>
      </form>

      <RecentFonts disabled={disabled} onOpen={onRecent} />
    </div>
  )
}
