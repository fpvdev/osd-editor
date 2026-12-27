import { useEffect, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'wouter'

import { EditableTitle } from '@/components/EditableTitle'
import { Badge } from '@/components/ui/badge'
import { HOME_PATH, startPath, type Section } from '@/lib/sections'
import { cn } from '@/lib/utils'

const LINK_CLASS = 'rounded-md outline-none focus-visible:ring-3 focus-visible:ring-ring/50'

interface AppHeaderProps {
  /** Missing on the page where a tool is chosen. */
  section?: Section
  /** The name of the open file. Missing outside the editors. */
  title?: string
  badge?: string
  onRename?: (title: string) => void
  /** Called before a link leaves the page. The event can be prevented. */
  onLeave?: (event: MouseEvent, path: string) => void
  /** Uses the whole width of the window. */
  isWide?: boolean
  children?: ReactNode
}

export function AppHeader(props: AppHeaderProps) {
  const { section, title, badge, onRename, onLeave, isWide, children } = props

  useEffect(() => {
    document.title = `${section?.label ?? 'OSD Editor'} - FPVdev`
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
        {section ? (
          <Link
            href={HOME_PATH}
            aria-label="FPVdev, all tools"
            title="All tools"
            onClick={(event) => onLeave?.(event, HOME_PATH)}
            className={cn('shrink-0', LINK_CLASS)}
          >
            {logo}
          </Link>
        ) : (
          <div className="shrink-0">{logo}</div>
        )}
        {section && title && (
          <Link
            href={startPath(section)}
            onClick={(event) => onLeave?.(event, startPath(section))}
            className={cn(sectionClass, LINK_CLASS, 'transition-colors hover:text-foreground')}
          >
            {section.label}
          </Link>
        )}
        {section && !title && <span className={sectionClass}>{section.label}</span>}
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
