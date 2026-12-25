import type { ReactNode } from 'react'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

interface ParamDetailsDialogProps {
  name: string
  children: ReactNode
  onClose: () => void
}

/** Small screens have no place for the details next to the list. */
export function ParamDetailsDialog({ name, children, onClose }: ParamDetailsDialogProps) {
  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent
        className="max-h-[calc(100svh-2rem)] overflow-y-auto lg:hidden"
        onOpenAutoFocus={(event) => {
          // Focus in the field would open the keyboard of a phone.
          event.preventDefault()

          if (event.currentTarget instanceof HTMLElement) {
            event.currentTarget.focus()
          }
        }}
      >
        <DialogHeader className="sr-only">
          <DialogTitle>{name}</DialogTitle>
          <DialogDescription>Description and value of the parameter</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}
