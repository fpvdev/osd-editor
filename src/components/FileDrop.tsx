import { CircleCheckIcon, UploadIcon } from 'lucide-react'
import { useRef, type ReactNode } from 'react'

import { useDroppedFiles } from '@/hooks/useDroppedFiles'
import { isCovered } from '@/lib/popups'
import { cn } from '@/lib/utils'

interface FileDropProps {
  accept: string
  hint: string
  multiple?: boolean
  disabled?: boolean
  className?: string
  /** The file that is open already. It is shown instead of the children. */
  chosen?: string
  children: ReactNode
  onFiles: (files: File[]) => void
}

/** A field for files. They can also be dropped next to it. */
export function FileDrop(props: FileDropProps) {
  const { accept, hint, multiple, disabled, className, chosen, children, onFiles } = props
  const Icon = chosen ? CircleCheckIcon : UploadIcon
  const button = useRef<HTMLButtonElement>(null)
  const input = useRef<HTMLInputElement>(null)

  useDroppedFiles((files) => {
    if (!isCovered(button.current!)) {
      onFiles(files)
    }
  }, !disabled)

  return (
    <>
      <button
        ref={button}
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        className={cn(
          'flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-foreground/25 px-6 py-8 transition-colors outline-none hover:border-primary hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-50 enabled:in-data-dragging:border-primary enabled:in-data-dragging:bg-muted/40',
          chosen && 'border-solid border-primary/50',
          className,
        )}
      >
        <Icon className="size-6 text-primary" />
        <span title={chosen} className={cn('font-medium', chosen && 'max-w-full truncate')}>
          {chosen ?? children}
        </span>
        <span className="text-sm text-muted-foreground">{hint}</span>
      </button>
      <input
        ref={input}
        type="file"
        hidden
        multiple={multiple}
        accept={accept}
        onChange={(event) => {
          onFiles([...(event.target.files ?? [])])
          event.target.value = ''
        }}
      />
    </>
  )
}
