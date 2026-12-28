import { isNote } from '../cli'
import { loadAnalogFont } from '../font/analog'

import { compareSettings } from './compareSettings'
import { layoutScopes } from './exportScopes'
import { NO_SETTINGS, type OsdModel } from './model'

interface CommandLineOptions {
  /** The name of the firmware, which its configurator has too. */
  name: string
  /** The address of the font that the configurator writes by default. */
  analogFont: string
  isOsdSetting: OsdModel['isOsdSetting']
  describe: OsdModel['describe']
  /** The values that need nothing from the firmware: defaults and elements that are off. */
  isUnused: (name: string, value: number) => boolean
}

/** What the models of INAV and Betaflight have in common. Their settings go to a command line. */
export const commandLineModel = (options: CommandLineOptions) => {
  const { name, analogFont, isOsdSetting, describe, isUnused } = options

  return {
    isScreenOn: () => true,
    turnOn: () => [],
    prepareScreen: () => [],
    gridOf: () => null,
    screenSettings: () => NO_SETTINGS,
    warnings: () => [],
    exportNote: () => null,
    analogFonts: {
      options: [{ id: 0, label: `${name} default` }],
      description: `${name} Configurator writes the font to the OSD chip. Choose the same one here.`,
      fileHint: `MCM that you upload with ${name} Configurator`,
      load: () => loadAnalogFont(analogFont),
      selected: () => 0,
      select: () => [],
    },
    isOsdSetting,
    describe,
    exportScopes: (changes) => layoutScopes(changes, isOsdSetting),
    guide: {
      extension: 'txt',
      unit: 'setting',
      text: `Paste the text into the CLI tab of ${name} Configurator. It saves and restarts at the end.`,
      isPasted: true,
    },
    compareDevice: (device, layout) =>
      compareSettings(device, layout, {
        isOsdSetting: (setting) => isOsdSetting(setting) && !isNote(setting),
        isUnused,
        labelOf: (setting, value) => describe(setting, value).name,
      }),
  } satisfies Partial<OsdModel>
}
