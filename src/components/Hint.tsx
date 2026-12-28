import { useState, type FocusEvent, type ReactElement, type ReactNode } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

/** The focus also comes back from a closed dialog, and then nobody asks what the button does. */
function ignoreHiddenFocus(event: FocusEvent<HTMLElement>) {
  if (!event.currentTarget.matches(':focus-visible')) {
    event.preventDefault()
  }
}

interface HintProps {
  text: string
  /** Of the tooltip. */
  className?: string
  children: ReactElement
}

/** Says at once what an icon without a text means. */
export function Hint({ text, className, children }: HintProps) {
  return (
    <Tooltip>
      <TooltipTrigger asChild onFocus={ignoreHiddenFocus}>
        {children}
      </TooltipTrigger>
      <TooltipContent className={className}>{text}</TooltipContent>
    </Tooltip>
  )
}

interface HintIconProps {
  text: string
  className?: string
  children: ReactNode
}

/** An icon that only tells something. */
export function HintIcon({ text, className, children }: HintIconProps) {
  const [isOpen, setIsOpen] = useState(false)

  return (
    <Tooltip open={isOpen} onOpenChange={setIsOpen}>
      <TooltipTrigger
        aria-label={text}
        onClick={(event) => {
          // Touch screens have no hover, and a click would close it.
          event.preventDefault()
          setIsOpen(true)
        }}
        className={cn(
          'shrink-0 cursor-default rounded-sm py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
          className,
        )}
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side="left">{text}</TooltipContent>
    </Tooltip>
  )
}
