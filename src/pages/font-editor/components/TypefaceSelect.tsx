import { UploadIcon } from 'lucide-react'
import { useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { typefaceFromFile, type Typeface } from '@/lib/edit/typefaces'
import { FontError } from '@/lib/font/types'

import { TypefacePicker } from './TypefacePicker'

interface TypefaceSelectProps {
  value: Typeface
  failed: boolean
  onChange: (typeface: Typeface) => void
}

export function TypefaceSelect({ value, failed, onChange }: TypefaceSelectProps) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  const upload = async (file: File | undefined) => {
    if (!file) {
      return
    }

    setError(null)

    try {
      onChange(await typefaceFromFile(file))
    } catch (cause) {
      setError(cause instanceof FontError ? cause.message : 'Could not read the file.')
    }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2">
        <span className="text-sm font-medium">Typeface</span>
        <TypefacePicker value={value} onChange={onChange} />
        <Button variant="outline" onClick={() => input.current?.click()}>
          <UploadIcon />
          Upload
        </Button>
        <input
          ref={input}
          type="file"
          hidden
          accept=".ttf,.otf,.woff,.woff2"
          onChange={(event) => {
            upload(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </div>
      {(error || failed) && (
        <p className="text-sm text-destructive">{error ?? 'Could not load the typeface.'}</p>
      )}
    </div>
  )
}
