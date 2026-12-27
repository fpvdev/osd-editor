import { ExternalLinkIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { AppHeader } from '@/components/AppHeader'
import { GitHubIcon } from '@/components/GitHubIcon'
import { Button } from '@/components/ui/button'
import type { Section } from '@/lib/sections'

const REPOSITORY = 'https://github.com/fpvdev/osd-editor'

interface StartHeaderProps {
  /** Missing on the page where a tool is chosen. */
  section?: Section
  children?: ReactNode
}

/** The header of the pages outside the editors. */
export function StartHeader({ section, children }: StartHeaderProps) {
  return (
    <AppHeader section={section}>
      {children}
      <Button variant="ghost" className="-mr-2 px-2 font-normal text-muted-foreground" asChild>
        <a
          href={REPOSITORY}
          target="_blank"
          rel="noreferrer"
          aria-label="Source code on GitHub"
          title="Source code on GitHub"
        >
          <GitHubIcon />
          <span className="max-sm:hidden">GitHub</span>
          <ExternalLinkIcon className="size-3.5 max-sm:hidden" />
        </a>
      </Button>
    </AppHeader>
  )
}
