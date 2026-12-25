import { useEffect, type ReactNode } from 'react'

import { EditableTitle } from '@/components/EditableTitle'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

const LINK =
  'cursor-pointer rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

interface AppHeaderProps {
  section?: string
  title?: string
  badge?: string
  onRename?: (title: string) => void
  /** Makes the logo a button that leads to the choice of a tool. */
  onHome?: () => void
  /** Makes the name of the section a button that leads to its start page. */
  onSection?: () => void
  /** Uses the whole width of the window. */
  isWide?: boolean
  children?: ReactNode
}

export function AppHeader(props: AppHeaderProps) {
  const { section, title, badge, onRename, onHome, onSection, isWide, children } = props

  useEffect(() => {
    document.title = `${section ?? 'OSD Editor'} - FPVdev`
  }, [section])

  const logo = (
    <>
      {title && <img src="./favicon.svg" alt="" className="size-6 sm:hidden" />}
      <img
        src="./logo.svg"
        alt="FPVdev"
        className={cn('h-[26px] w-[130px]', title && 'max-sm:hidden')}
      />
    </>
  )

  const sectionClass = cn(
    'shrink-0 text-sm text-muted-foreground',
    title ? 'hidden xl:inline' : 'max-[359px]:hidden',
  )

  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div
        className={cn('mx-auto flex h-14 items-center gap-3 px-4 sm:px-6', !isWide && 'max-w-7xl')}
      >
        {onHome ? (
          <button
            type="button"
            aria-label="Choose another tool"
            title="Choose another tool"
            onClick={onHome}
            className={cn('shrink-0', LINK)}
          >
            {logo}
          </button>
        ) : (
          <div className="shrink-0">{logo}</div>
        )}
        {section && onSection ? (
          <button
            type="button"
            title="Back to the start page"
            onClick={onSection}
            className={cn(sectionClass, LINK, 'transition-colors hover:text-foreground')}
          >
            {section}
          </button>
        ) : (
          section && <span className={sectionClass}>{section}</span>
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
