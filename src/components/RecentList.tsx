import { XIcon } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'

import { Hint } from '@/components/Hint'
import { Button } from '@/components/ui/button'
import type { RecentItem } from '@/lib/recent'
import { cn } from '@/lib/utils'

const DATE = new Intl.DateTimeFormat('en', {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

interface RecentListProps<Item extends RecentItem> {
  disabled?: boolean
  className?: string
  /** These functions must stay the same between renders. */
  list: () => Promise<Item[]>
  remove?: (id: string) => Promise<void>
  details?: (item: Item) => string[]
  icon?: (item: Item) => ReactNode
  onOpen: (id: string) => void
}

export function RecentList<Item extends RecentItem>(props: RecentListProps<Item>) {
  const { disabled, className, list, remove, details, icon, onOpen } = props
  const [items, setItems] = useState<Item[]>([])

  useEffect(() => {
    let isCurrent = true

    list().then(
      (found) => isCurrent && setItems(found),
      () => {},
    )

    return () => {
      isCurrent = false
    }
  }, [list])

  const forget = (id: string) => {
    setItems((current) => current.filter((item) => item.id !== id))
    remove?.(id).catch(() => {})
  }

  if (items.length === 0) {
    return null
  }

  return (
    <section className="space-y-2">
      <h2 className="text-sm font-medium">Recent</h2>
      <ul className={cn('grid gap-2 sm:grid-cols-2', className)}>
        {items.map((item) => (
          <li key={item.id} className="relative min-w-0">
            <Button
              variant="outline"
              disabled={disabled}
              title={item.name}
              className="h-auto w-full justify-start py-2 pr-10 pl-3 text-left"
              onClick={() => onOpen(item.id)}
            >
              {icon?.(item)}
              <span className="min-w-0">
                <span className="block truncate">{item.name}</span>
                <span className="flex text-xs font-normal whitespace-pre text-muted-foreground">
                  {details && <span className="truncate">{details(item).join(' · ')}</span>}
                  <span>
                    {details && ' · '}
                    {DATE.format(item.savedAt)}
                  </span>
                </span>
              </span>
            </Button>
            {remove && (
              <Hint text="Remove from recent">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${item.name} from recent`}
                  className="absolute inset-y-0 right-1.5 my-auto text-muted-foreground"
                  onClick={() => forget(item.id)}
                >
                  <XIcon />
                </Button>
              </Hint>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
