import { useEffect, type MouseEvent, type ReactNode } from 'react'
import { Link } from 'wouter'

import { EditableTitle } from '@/components/EditableTitle'
import { Badge } from '@/components/ui/badge'
import { HOME, type Section } from '@/lib/sections'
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
    document.title = (section ?? HOME).title
  }, [section])

  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div
        className={cn('mx-auto flex h-14 items-center gap-3 px-4 sm:px-6', !isWide && 'max-w-7xl')}
      >
        <Link
          href={HOME.path}
          aria-label="FPVdev, all tools"
          title="All tools"
          onClick={(event) => onLeave?.(event, HOME.path)}
          className={cn('shrink-0', LINK_CLASS)}
        >
          {title && (
            <img
              src={`${import.meta.env.BASE_URL}favicon.svg`}
              alt=""
              className="size-6 sm:hidden"
            />
          )}
          <img
            src={`${import.meta.env.BASE_URL}logo.svg`}
            alt=""
            className={cn('h-[26px] w-[130px]', title && 'max-sm:hidden')}
          />
        </Link>
        {section && (
          <Link
            href={section.path}
            onClick={(event) => onLeave?.(event, section.path)}
            className={cn(
              'shrink-0 text-sm text-muted-foreground transition-colors hover:text-foreground',
              title ? 'hidden xl:inline' : 'max-sm:hidden',
              LINK_CLASS,
            )}
          >
            {section.label}
          </Link>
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
