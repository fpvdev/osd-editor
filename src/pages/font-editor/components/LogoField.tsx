import { ImageIcon, XIcon } from 'lucide-react'
import { useRef, useState } from 'react'

import { ColorField } from '@/components/Fields'
import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import type { Logo } from '@/lib/edit/logo'
import { loadImage } from '@/lib/edit/picture'
import { FontError } from '@/lib/font/types'
import { cn } from '@/lib/utils'

const MAX_LENGTH = 80
const FIELD_HEIGHT = 'h-14.5 min-h-0 md:h-12.5'

interface LogoFieldProps {
  value: Logo
  /** Color of the text. */
  color: string
  /** Called when the logo is about to change, so that it can be shown. */
  onEdit: () => void
  onChange: (logo: Logo) => void
  onColorChange: (color: string) => void
}

export function LogoField({ value, color, onEdit, onChange, onColorChange }: LogoFieldProps) {
  const input = useRef<HTMLInputElement>(null)
  const [error, setError] = useState<string | null>(null)

  const isText = typeof value === 'string'

  const change = (logo: Logo) => {
    onEdit()
    onChange(logo)
  }

  const upload = async (file: File | undefined) => {
    if (!file) {
      return
    }

    setError(null)

    try {
      change(await loadImage(file))
    } catch (cause) {
      setError(cause instanceof FontError ? cause.message : 'Could not read the image.')
    }
  }

  return (
    <div className="min-w-0 stacked:col-start-2">
      <div className="mb-1.5 flex h-6 items-center gap-3 short:mb-1">
        <span className="mr-auto text-sm font-medium">Logo</span>
        {isText && (
          <ColorField
            isSmall
            label="Color"
            value={color}
            onChange={(next) => {
              onEdit()
              onColorChange(next)
            }}
          />
        )}
        <Button variant="outline" size="sm" onClick={() => input.current?.click()}>
          <ImageIcon />
          Image
        </Button>
        <input
          ref={input}
          type="file"
          hidden
          accept="image/*,.svg"
          onChange={(event) => {
            upload(event.target.files?.[0])
            event.target.value = ''
          }}
        />
      </div>
      {isText ? (
        <Textarea
          aria-label="Logo text"
          placeholder="Your text"
          rows={2}
          maxLength={MAX_LENGTH}
          value={value}
          onFocus={onEdit}
          onChange={(event) => change(event.target.value)}
          className={cn(FIELD_HEIGHT, 'field-sizing-fixed resize-none py-1')}
        />
      ) : (
        <div className={cn(FIELD_HEIGHT, 'flex items-center rounded-lg border px-2.5')}>
          <span className="min-w-0 flex-1 truncate text-sm">{value.name}</span>
          <Hint text="Remove the image">
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label="Remove the image"
              onClick={() => change('')}
            >
              <XIcon />
            </Button>
          </Hint>
        </div>
      )}
      {error && <p className="mt-1.5 text-sm text-destructive">{error}</p>}
    </div>
  )
}
