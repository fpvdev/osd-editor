import type { ReactNode } from 'react'
import { Link } from 'wouter'

import { SECTIONS } from '@/lib/sections'

import type { Tool } from '../recentWork'

import { ToolIcon } from './ToolIcon'

interface ToolCardProps {
  tool: Tool
  description: string
  /** Shows what the tool works with. */
  children: ReactNode
}

export function ToolCard({ tool, description, children }: ToolCardProps) {
  const { path, label } = SECTIONS[tool]

  return (
    <Link
      href={path}
      className="group flex flex-col rounded-xl sm:max-lg:flex-row sm:max-lg:items-center border bg-card p-2 outline-none transition-colors hover:border-primary/60 focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      <div
        aria-hidden
        className="relative aspect-video overflow-hidden sm:max-lg:w-80 sm:max-lg:shrink-0 rounded-lg bg-background"
      >
        {children}
      </div>
      <div className="flex gap-3 px-2 pt-3 pb-2">
        <ToolIcon tool={tool} />
        <div className="space-y-1">
          <h2 className="font-medium transition-colors group-hover:text-primary">{label}</h2>
          <p className="text-sm text-pretty text-muted-foreground">{description}</p>
        </div>
      </div>
    </Link>
  )
}
