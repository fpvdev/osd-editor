import { KO_FI } from '@/lib/links'
import { cn } from '@/lib/utils'

/** A quiet line for the windows that tell about a finished work. */
export function DonateNote({ className }: { className?: string }) {
  return (
    <p className={cn('text-center text-xs text-muted-foreground', className)}>
      Free and open source.{' '}
      <a
        href={KO_FI}
        target="_blank"
        rel="noreferrer"
        className="underline underline-offset-3 hover:text-foreground"
      >
        Donate on Ko-fi
      </a>
    </p>
  )
}
