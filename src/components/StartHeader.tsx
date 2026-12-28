import { CoffeeIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { AppHeader } from '@/components/AppHeader'
import { GitHubIcon } from '@/components/GitHubIcon'
import { Button } from '@/components/ui/button'
import { KO_FI, REPOSITORY } from '@/lib/links'
import type { Section } from '@/lib/sections'

interface OutsideLinkProps {
  href: string
  label: string
  title: string
  icon: ReactNode
}

function OutsideLink({ href, label, title, icon }: OutsideLinkProps) {
  return (
    <Button variant="ghost" className="px-2 font-normal text-muted-foreground" asChild>
      <a href={href} target="_blank" rel="noreferrer" aria-label={title} title={title}>
        {icon}
        <span className="max-[349px]:hidden">{label}</span>
      </a>
    </Button>
  )
}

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
      <div className="-mr-2 flex">
        <OutsideLink
          href={KO_FI}
          label="Donate"
          title="Donate on Ko-fi"
          icon={<CoffeeIcon className="size-5" />}
        />
        <OutsideLink
          href={REPOSITORY}
          label="GitHub"
          title="Source code on GitHub"
          icon={<GitHubIcon />}
        />
      </div>
    </AppHeader>
  )
}
