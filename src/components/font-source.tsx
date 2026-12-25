import { useState, type FormEvent } from 'react'
import { FileDrop } from '@/components/file-drop'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

const HDZERO = 'https://github.com/hd-zero/hdzero-goggle/blob/main/mkapp/app/resource/OSD/FC'
const ARDUPILOT =
  'https://github.com/ArduPilot/ardupilot/blob/master/libraries/AP_OSD/fonts/HDFonts/WalkSnail/userfont'
const WTFOS = 'https://github.com/fpv-wtf/msp-osd/blob/main/fonts'

const EXAMPLES = [
  { label: 'Betaflight', source: 'HDZero', url: `${HDZERO}/BTFL_000.bmp` },
  { label: 'INAV', source: 'HDZero', url: `${HDZERO}/INAV_000.bmp` },
  { label: 'ArduPilot', source: 'Walksnail', url: `${ARDUPILOT}/WS_APC_Europa_24.png` },
  { label: 'Betaflight', source: 'wtfos', url: `${WTFOS}/font_btfl_hd.png` },
]

interface FontSourceProps {
  disabled: boolean
  onFiles: (files: File[]) => void
  onUrl: (url: string) => void
}

export function FontSource({ disabled, onFiles, onUrl }: FontSourceProps) {
  const [url, setUrl] = useState('')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (url.trim()) onUrl(url)
  }

  return (
    <div className="space-y-8">
      <FileDrop
        multiple
        disabled={disabled}
        accept=".png,.bmp,.bin"
        hint="PNG, BMP or BIN"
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

      <div className="space-y-2">
        <h2 className="text-sm font-medium">Official fonts</h2>
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((example) => (
            <Button
              key={example.url}
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => onUrl(example.url)}
            >
              {example.label}
              <span className="text-muted-foreground">{example.source}</span>
            </Button>
          ))}
        </div>
      </div>
    </div>
  )
}
