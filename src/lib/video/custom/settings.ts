import type { FlightLog } from '../../log/flightLog'
import type { CheckSetting, ColorSetting, NumberSetting } from '../../osd/model'
import type { Changes, Values } from '../../values'

/** The opacity that a background gets with its first color, in percent. */
const SEEN_OPACITY = 35

export const readColor = (value: number) => `#${value.toString(16).padStart(6, '0')}`
const writeColor = (color: string) => parseInt(color.slice(1), 16)

type Described<T extends { change: unknown }> = Omit<T, 'change'>

/** A color that is kept in a setting. */
export const colorSetting = (
  setting: string,
  described: Described<ColorSetting>,
): ColorSetting => ({
  ...described,
  change: (color) => [[setting, writeColor(color)]],
})

export const opacitySetting = (setting: string, name: string, value: number): NumberSetting => ({
  name,
  label: 'Opacity',
  value,
  min: 0,
  max: 100,
  change: (percent) => [[setting, percent]],
})

interface Background {
  color: string
  /** Percent. */
  opacity: number
}

/** A chosen color is always seen. */
export function backgroundSetting(
  settings: { color: string; opacity: string },
  { color, opacity }: Background,
): ColorSetting {
  return {
    part: 'background',
    name: 'Color of the background',
    label: 'Background',
    value: color,
    change: (next) => [
      [settings.color, writeColor(next)],
      [settings.opacity, opacity || SEEN_OPACITY],
    ],
    opacity: opacitySetting(settings.opacity, 'Opacity of the background', opacity),
  }
}

export const checkSetting = (setting: string, label: string, value: boolean): CheckSetting => ({
  name: label,
  label,
  value,
  change: (isOn) => [[setting, Number(isOn)]],
})

/** Empty when the flight had no waypoints. */
export function waypointSettings(
  names: { isShown: string; color: string },
  values: { isShown: boolean; color: string },
  { missions }: FlightLog,
): { checks: CheckSetting[]; colors: ColorSetting[] } {
  if (missions.every(({ waypoints }) => waypoints.length === 0)) {
    return { checks: [], colors: [] }
  }

  return {
    checks: [checkSetting(names.isShown, 'Waypoints', values.isShown)],
    colors: [
      colorSetting(names.color, {
        part: 'waypoint',
        name: 'Color of the waypoints',
        label: 'Waypoints',
        value: values.color,
        isDisabled: !values.isShown,
      }),
    ],
  }
}

/** Null when the look is the usual one. */
export function resetLook(values: Values, usual: Record<string, number>): Changes | null {
  const changes = Object.entries(usual)

  return changes.every(([name, value]) => (values.get(name) ?? value) === value) ? null : changes
}
