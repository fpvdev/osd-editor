import { Collapsible } from 'radix-ui'
import type { ReactNode } from 'react'

interface SlidingBlockProps {
  isOpen: boolean
  children: ReactNode
}

/** Slides out from under the row above it, while the picture makes place for it. */
export function SlidingBlock({ isOpen, children }: SlidingBlockProps) {
  return (
    <Collapsible.Root open={isOpen}>
      <Collapsible.Content className="overflow-hidden duration-200 ease-out data-open:animate-collapsible-down data-closed:animate-collapsible-up">
        <div className="pt-3">{children}</div>
      </Collapsible.Content>
    </Collapsible.Root>
  )
}
