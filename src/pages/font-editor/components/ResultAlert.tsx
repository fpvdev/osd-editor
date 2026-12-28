import { DonateNote } from '@/components/DonateNote'
import { AlertDialogCancel } from '@/components/ui/alert-dialog'

import { ExportAlert } from './ExportAlert'

export interface ExportResult {
  title: string
  /** What went wrong, or the steps that are left to do in the goggles. */
  details: string | string[]
}

interface ResultAlertProps {
  result: ExportResult
  onClose: () => void
}

/** Tells how the export ended. */
export function ResultAlert({ result: { title, details }, onClose }: ResultAlertProps) {
  if (typeof details === 'string') {
    return (
      <ExportAlert
        status="failed"
        title={title}
        buttons={<AlertDialogCancel>Close</AlertDialogCancel>}
        onClose={onClose}
      >
        {details}
      </ExportAlert>
    )
  }

  return (
    <ExportAlert
      status="done"
      title={title}
      buttons={<AlertDialogCancel variant="default">Done</AlertDialogCancel>}
      onClose={onClose}
    >
      <ol className="list-decimal space-y-1 pl-4 text-left">
        {details.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <DonateNote className="mt-4" />
    </ExportAlert>
  )
}
