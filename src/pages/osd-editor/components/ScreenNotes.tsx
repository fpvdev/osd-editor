import { InfoIcon, TriangleAlertIcon } from 'lucide-react'

interface ScreenNotesProps {
  warnings: string[]
  note: string | null
}

/** Shown under the preview. */
export function ScreenNotes({ warnings, note }: ScreenNotesProps) {
  return (
    <>
      {warnings.length > 0 && (
        <ul className="space-y-2 text-sm text-pretty text-muted-foreground">
          {warnings.map((warning) => (
            <li key={warning} className="flex gap-2">
              <TriangleAlertIcon className="mt-0.5 size-4 shrink-0 text-amber-400" />
              {warning}
            </li>
          ))}
        </ul>
      )}
      {note && (
        <p className="flex gap-2 text-sm text-pretty text-muted-foreground">
          <InfoIcon className="mt-0.5 size-4 shrink-0" />
          {note}
        </p>
      )}
    </>
  )
}
