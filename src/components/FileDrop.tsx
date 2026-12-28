import { CircleCheckIcon, UploadIcon } from 'lucide-react'
import { useRef, type ReactNode } from 'react'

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

export function FileDrop(props: FileDropProps) {
  const { accept, hint, multiple, disabled, className, chosen, children, onFiles } = props
  const Icon = chosen ? CircleCheckIcon : UploadIcon
  const input = useRef<HTMLInputElement>(null)

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => input.current?.click()}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onFiles([...event.dataTransfer.files])
        }}
        className={cn(
          'flex w-full cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-foreground/25 px-6 py-8 transition-colors outline-none hover:border-primary hover:bg-muted/40 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-50',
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
