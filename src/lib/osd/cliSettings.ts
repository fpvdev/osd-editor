import type { Changes } from '../values'

import type { CheckSetting, ChoiceSetting, NumberSetting, Option, OsdSettings } from './model'

interface NumberInfo<Name> {
  name: Name
  label: string
  min: number
  max: number
  /** How many units of the firmware are in one of these. */
  scale?: number
}

export interface SettingsInfo<Name> {
  /** The ids of the options are the values of the firmware. */
  choices: { name: Name; label: string; options: readonly Option[] }[]
  numbers: NumberInfo<Name>[]
  checks: { name: Name; label: string }[]
}

/** Options for the values 0, 1, 2 and so on. */
export const numberedOptions = (...labels: string[]): Option[] =>
  labels.map((label, i) => ({ id: String(i), label }))

/** The fields of settings that keep one value each. */
export const createSettings = <Name extends string>(
  { choices, numbers, checks }: SettingsInfo<Name>,
  read: (name: Name) => number,
): OsdSettings => {
  const set = (name: Name, value: number): Changes => [[name, value]]

  return {
    choices: choices.map((info): ChoiceSetting => ({
      ...info,
      value: String(read(info.name)),
      change: (value) => set(info.name, Number(value)),
    })),
    numbers: numbers.map(({ scale = 1, ...info }): NumberSetting => ({
      ...info,
      value: read(info.name) / scale,
      isInteger: scale === 1,
      change: (value) => set(info.name, Math.round(value * scale)),
    })),
    checks: checks.map((info): CheckSetting => ({
      ...info,
      value: read(info.name) !== 0,
      change: (isOn) => set(info.name, isOn ? 1 : 0),
    })),
  }
}
