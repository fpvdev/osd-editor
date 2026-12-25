import { useEffect, type ReactNode } from 'react'
import { EditableTitle } from '@/components/editable-title'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface AppHeaderProps {
  section: string
  title?: string
  badge?: string
  onRename?: (title: string) => void
  /** Makes the logo a button. */
  onHome?: () => void
  children?: ReactNode
}

export function AppHeader(props: AppHeaderProps) {
  const { section, title, badge, onRename, onHome, children } = props

  useEffect(() => {
    document.title = `${section} - FPVdev`
  }, [section])

  const logo = (
    <>
      {title && <img src="./favicon.svg" alt="" className="size-6 sm:hidden" />}
      <img
        src="./logo.svg"
        alt="FPVdev"
        className={cn('h-[26px] w-[130px]', title && 'max-sm:hidden')}
      />
      <span className={cn('text-sm text-muted-foreground', title && 'hidden xl:inline')}>
        {section}
      </span>
    </>
  )

  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
        {onHome ? (
          <button
            type="button"
            aria-label="Back to the start page"
            title="Back to the start page"
            onClick={onHome}
            className="flex shrink-0 cursor-pointer items-center gap-3 rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            {logo}
          </button>
        ) : (
          <div className="flex shrink-0 items-center gap-3">{logo}</div>
        )}
        {title && onRename && (
          <>
            <span aria-hidden className="hidden h-5 border-l xl:block" />
            <EditableTitle title={title} onRename={onRename} />
            <Badge variant="secondary" className="hidden lg:inline-flex">
              {badge}
            </Badge>
          </>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">{children}</div>
      </div>
    </header>
  )
}
