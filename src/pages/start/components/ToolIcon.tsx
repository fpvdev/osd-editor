import {
  ClapperboardIcon,
  RectangleGogglesIcon,
  SlidersHorizontalIcon,
  TypeIcon,
} from 'lucide-react'

import { cn } from '@/lib/utils'

import type { Tool } from '../recentWork'

const ICONS = {
  font: { Icon: TypeIcon, className: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400' },
  osd: {
    Icon: RectangleGogglesIcon,
    className: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  },
  video: {
    Icon: ClapperboardIcon,
    className: 'bg-rose-500/15 text-rose-600 dark:text-rose-400',
  },
  params: {
    Icon: SlidersHorizontalIcon,
    className: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  },
}

/** Marks the cards and the documents of a tool alike. */
export function ToolIcon({ tool }: { tool: Tool }) {
  const { Icon, className } = ICONS[tool]

  return (
    <span
      aria-hidden
      className={cn('grid size-8 shrink-0 place-items-center rounded-md', className)}
    >
      <Icon className="size-4" />
    </span>
  )
}
