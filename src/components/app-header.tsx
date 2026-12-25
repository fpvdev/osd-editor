import type { ReactNode } from 'react'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

interface AppHeaderProps {
  title?: string
  badge?: string
  children?: ReactNode
}

export function AppHeader({ title, badge, children }: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background">
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4 sm:px-6">
        <img src="./favicon.svg" alt="" className={cn('size-6', title && 'max-sm:hidden')} />
        <span className={cn('shrink-0 font-semibold', title && 'hidden xl:inline')}>
          OSD Editor
        </span>
        {title && (
          <>
            <span aria-hidden className="hidden h-5 border-l xl:block" />
            <h1 className="truncate text-sm font-medium" title={title}>
              {title}
            </h1>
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
