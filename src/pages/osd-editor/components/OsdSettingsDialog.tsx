import { useId } from 'react'

import { ChoiceSelect } from '@/components/ChoiceSelect'
import { CheckField } from '@/components/Fields'
import { NumberField } from '@/components/NumberField'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { Changes } from '@/hooks/useParamChanges'
import { OUTPUT, SYMBOL_OPTIONS, symbolSet } from '@/lib/ardupilot/goggles'
import { param, type Params } from '@/lib/ardupilot/params'
import { FIRMWARES, type Firmware } from '@/lib/symbols'

const UNITS = [
  { id: '0', label: 'Metric' },
  { id: '1', label: 'Imperial' },
  { id: '2', label: 'SI' },
  { id: '3', label: 'Aviation' },
]

const OUTPUTS = [
  { id: String(OUTPUT.displayPort), label: 'HD goggles, DisplayPort' },
  { id: String(OUTPUT.analog), label: 'Analog video, MAX7456' },
]

const OPTIONS = [
  { bit: 0, label: 'Join the decimal point with a digit' },
  { bit: 4, label: 'Hide the crosshair of the horizon' },
  { bit: 6, label: 'Aviation style horizon' },
  { bit: 2, label: 'Inverted roll of the horizon' },
  { bit: 1, label: 'Wind arrow shows where the wind comes from' },
  { bit: 5, label: 'Arrows for Betaflight fonts' },
  { bit: 3, label: 'Miles start at 5280 ft instead of 10000 ft' },
  { bit: 7, label: 'Radio mode before the link quality' },
]

interface NumberSetting {
  name: string
  label: string
  min: number
  max: number
  isInteger?: boolean
  /** Only some builds have it. */
  isCustom?: boolean
}

const NUMBERS: NumberSetting[] = [
  { name: 'OSD_W_BATVOLT', label: 'Battery, V', min: 0, max: 100, isInteger: false },
  { name: 'OSD_W_AVGCELLV', label: 'Cell, V', min: 0, max: 100, isInteger: false },
  { name: 'OSD_W_RESTVOLT', label: 'Resting battery, V', min: 0, max: 100, isInteger: false },
  { name: 'OSD_W_ACRVOLT', label: 'Resting cell, V', min: 0, max: 100, isInteger: false },
  { name: 'OSD_W_RSSI', label: 'RSSI', min: -128, max: 100 },
  { name: 'OSD_W_LQ', label: 'Link quality, %', min: 0, max: 100, isCustom: true },
  { name: 'OSD_W_SNR', label: 'Signal to noise, dB', min: -20, max: 10, isCustom: true },
  { name: 'OSD_W_NSAT', label: 'Satellites', min: 1, max: 30 },
  { name: 'OSD_W_TERR', label: 'Terrain, m', min: -1, max: 3000 },
  { name: 'OSD_W_STALL', label: 'Stall margin, %', min: -1, max: 100, isCustom: true },
  { name: 'OSD_CELL_COUNT', label: 'Cells in the battery', min: -1, max: 50 },
  { name: 'OSD_MSG_TIME', label: 'Message time, s', min: 1, max: 20 },
]

const ANALOG_NUMBERS: NumberSetting[] = [
  { name: 'OSD_H_OFFSET', label: 'Horizontal offset', min: 0, max: 63 },
  { name: 'OSD_V_OFFSET', label: 'Vertical offset', min: 0, max: 31 },
]

interface OsdSettingsDialogProps {
  params: Params
  isAnalog: boolean
  onApply: (changes: Changes) => void
  onClose: () => void
}

export function OsdSettingsDialog(props: OsdSettingsDialogProps) {
  const { params, isAnalog, onApply, onClose } = props
  const id = useId()
  const options = param(params, 'OSD_OPTIONS')
  const numbers = isAnalog ? [...NUMBERS, ...ANALOG_NUMBERS] : NUMBERS

  const changeSymbols = (firmware: Firmware) => {
    const others = param(params, 'MSP_OPTIONS') & ~(SYMBOL_OPTIONS.betaflight | SYMBOL_OPTIONS.inav)
    const added = firmware === 'ardupilot' ? 0 : SYMBOL_OPTIONS[firmware]

    onApply([['MSP_OPTIONS', others | added]])
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[calc(100svh-2rem)] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>OSD settings</DialogTitle>
          <DialogDescription>They are the same for all screens.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 sm:grid-cols-[repeat(auto-fit,minmax(11rem,1fr))]">
          <div className="space-y-1.5">
            <p className="font-medium">Output</p>
            <ChoiceSelect
              label="OSD_TYPE"
              options={OUTPUTS}
              value={String(param(params, 'OSD_TYPE'))}
              placeholder={`OSD_TYPE ${param(params, 'OSD_TYPE')}`}
              className="w-full"
              onChange={(value) => onApply([['OSD_TYPE', Number(value)]])}
            />
          </div>
          <div className="space-y-1.5">
            <p className="font-medium">Units</p>
            <ChoiceSelect
              label="OSD_UNITS"
              options={UNITS}
              value={String(param(params, 'OSD_UNITS'))}
              className="w-full"
              onChange={(value) => onApply([['OSD_UNITS', Number(value)]])}
            />
          </div>
          {!isAnalog && (
            <div className="space-y-1.5">
              <p className="font-medium">Symbols for the font of</p>
              <ChoiceSelect
                label="MSP_OPTIONS"
                options={FIRMWARES}
                value={symbolSet(params)}
                className="w-full"
                onChange={changeSymbols}
              />
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="font-medium">Warnings and values</h3>
          <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
            {numbers
              .filter(({ name, isCustom }) => !isCustom || params.has(name))
              .map(({ name, label, min, max, isInteger }) => (
                <div key={name} className="flex items-center justify-between gap-3" title={name}>
                  <label htmlFor={id + name} className="text-muted-foreground">
                    {label}
                  </label>
                  <NumberField
                    id={id + name}
                    label={label}
                    value={Number(param(params, name).toPrecision(6))}
                    min={min}
                    max={max}
                    isInteger={isInteger}
                    className="w-20 text-right tabular-nums"
                    onChange={(value) => onApply([[name, value]])}
                  />
                </div>
              ))}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="font-medium">Look</h3>
          <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
            {OPTIONS.map(({ bit, label }) => (
              <CheckField
                key={bit}
                checked={(options & (1 << bit)) !== 0}
                onChange={() => onApply([['OSD_OPTIONS', options ^ (1 << bit)]])}
              >
                {label}
              </CheckField>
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
