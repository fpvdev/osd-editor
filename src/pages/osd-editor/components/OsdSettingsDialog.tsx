import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { OsdSettings } from '@/lib/osd/model'
import type { Changes } from '@/lib/values'

import { CheckSettingField, ChoiceSettingField, NumberSettingField } from './SettingFields'

interface OsdSettingsDialogProps {
  settings: OsdSettings
  onApply: (changes: Changes, mergeKey?: string) => void
  onClose: () => void
}

export function OsdSettingsDialog({ settings, onApply, onClose }: OsdSettingsDialogProps) {
  const { choices, numbers, checks } = settings

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>OSD settings</DialogTitle>
          <DialogDescription>They are the same for all screens.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
          {choices.map((setting) => (
            <ChoiceSettingField key={setting.label} setting={setting} onApply={onApply} />
          ))}
        </div>

        <div className="space-y-3">
          <h3 className="font-medium">Warnings and values</h3>
          <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {numbers.map((setting) => (
              <NumberSettingField key={setting.label} setting={setting} onApply={onApply} />
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="font-medium">Look</h3>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {checks.map((setting) => (
              <CheckSettingField key={setting.label} setting={setting} onApply={onApply} />
            ))}
          </div>
        </div>

        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
