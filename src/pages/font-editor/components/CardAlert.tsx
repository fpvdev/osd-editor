import { AlertDialogAction, AlertDialogCancel } from '@/components/ui/alert-dialog'

import { ExportAlert } from './ExportAlert'

interface CardAlertProps {
  /** The name of the chosen folder. */
  name: string
  /** What the card of these goggles has and this folder does not. */
  missing: string
  onChooseAgain: () => void
  onWrite: () => void
  onClose: () => void
}

/** Asks before writing to a folder that does not look like the card of the goggles. */
export function CardAlert({ name, missing, onChooseAgain, onWrite, onClose }: CardAlertProps) {
  /** The root of a drive on Windows is called “\”. */
  const folder = /[^\\/]/.test(name) ? `“${name}”` : 'This folder'

  return (
    <ExportAlert
      status="question"
      title="Is this the goggles card?"
      buttons={
        <>
          <AlertDialogAction variant="outline" onClick={onWrite}>
            Write anyway
          </AlertDialogAction>
          <AlertDialogCancel variant="default" onClick={onChooseAgain}>
            Choose again
          </AlertDialogCancel>
        </>
      }
      onClose={onClose}
    >
      {folder} has no {missing}. If the card is new or was formatted, write anyway.
    </ExportAlert>
  )
}
