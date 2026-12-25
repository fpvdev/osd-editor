import { XIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { StatusIcon, type Status } from '@/components/StatusIcon'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

interface ExportAlertProps {
  status: Status
  title: string
  children: ReactNode
  buttons: ReactNode
  onClose: () => void
}

/** An alert over the export dialog. */
export function ExportAlert({ status, title, children, buttons, onClose }: ExportAlertProps) {
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent className="data-[size=default]:sm:max-w-md">
        {/* The cross goes first, so the focus goes to the main button and not here. */}
        <AlertDialogCancel
          variant="ghost"
          size="icon-sm"
          aria-label="Close"
          className="absolute top-2 right-2"
        >
          <XIcon />
        </AlertDialogCancel>

        <div className="flex flex-col items-center gap-1 py-4 text-center">
          <StatusIcon status={status} />
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="wrap-anywhere">{children}</div>
          </AlertDialogDescription>
        </div>

        <AlertDialogFooter>{buttons}</AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
