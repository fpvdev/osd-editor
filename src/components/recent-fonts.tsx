import { useEffect, useState } from 'react'
import { XIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { listRecent, removeRecent, type RecentFont } from '@/lib/font/recent'
import { FHD_TILE } from '@/lib/font/types'
import { FIRMWARES } from '@/lib/symbols'

const DATE = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

const details = ({ firmware, tileWidth, savedAt }: RecentFont) =>
  [
    FIRMWARES.find(({ id }) => id === firmware)?.label,
    tileWidth === FHD_TILE.width ? '1080p' : '720p',
    DATE.format(savedAt),
  ].join(' · ')

interface RecentFontsProps {
  disabled: boolean
  onOpen: (id: string) => void
}

export function RecentFonts({ disabled, onOpen }: RecentFontsProps) {
  const [fonts, setFonts] = useState<RecentFont[]>([])

  useEffect(() => {
    let isCurrent = true
    listRecent().then(
      (list) => isCurrent && setFonts(list),
      () => {},
    )
    return () => {
      isCurrent = false
    }
  }, [])

  const remove = (id: string) => {
    setFonts((current) => current.filter((font) => font.id !== id))
    removeRecent(id).catch(() => {})
  }

  if (fonts.length === 0) return null
  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">Recent</h2>
      <ul className="grid gap-2 sm:grid-cols-2">
        {fonts.map((font) => (
          <li key={font.id} className="relative min-w-0">
            <Button
              variant="outline"
              disabled={disabled}
              title={font.name}
              className="h-auto w-full justify-start py-2 pr-10 pl-3 text-left"
              onClick={() => onOpen(font.id)}
            >
              <span className="min-w-0">
                <span className="block truncate">{font.name}</span>
                <span className="block truncate text-xs font-normal text-muted-foreground">
                  {details(font)}
                </span>
              </span>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={`Remove ${font.name} from recent`}
              title="Remove from recent"
              className="absolute inset-y-0 right-1.5 my-auto text-muted-foreground"
              onClick={() => remove(font.id)}
            >
              <XIcon />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  )
}
