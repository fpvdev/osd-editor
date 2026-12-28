import { isSameReading } from './ardupilot/device'
import { parseParams } from './ardupilot/file'
import { firmwareName } from './cli'
import { startHistory, type History } from './history'
import { createRecent, type RecentItem } from './recent'
import type { Values } from './values'

/** A parameter file with the changes made here. */
export interface ParamFile {
  name: string
  /** The text of the opened file. */
  source: string
  /** Created here, so there is no file with it. */
  isNew: boolean
  /** Each state has the values that differ from the source. */
  history: History<Values>
  /** Read from a flight controller, so written values are not changes anymore. */
  isDevice?: boolean
  /** Known only when a flight controller has sent them. */
  defaults?: Values
  /** The elements of a layout that only a video can show. */
  custom?: Values
}

/** Makes a document of a text without changes. */
export const openSource = (
  name: string,
  source: string,
  options: Partial<Pick<ParamFile, 'isNew' | 'isDevice' | 'defaults' | 'custom'>> = {},
): ParamFile => ({
  name,
  source,
  isNew: false,
  ...options,
  history: startHistory<Values>(new Map()),
})

interface StoredFile extends Omit<ParamFile, 'history'> {
  history?: History<Values>
  savedAt: number
}

export interface RecentFile extends RecentItem {
  source: string
  /** What was changed here. */
  changes?: Values
}

type PackedFile = Omit<StoredFile, 'savedAt'>

/** The numbers of ArduPilot parameters can change on their own, and a dump has only settings. */
const hasSameValues = (a: string, b: string) =>
  firmwareName(a) ? a === b : isSameReading(parseParams(a), parseParams(b))

/** The flight controller was read again, and nothing was changed here or there. */
const isRepeated = (stored: PackedFile, added: PackedFile) =>
  Boolean(stored.isDevice && added.isDevice) &&
  !stored.history &&
  !added.history &&
  stored.name === added.name &&
  hasSameValues(stored.source, added.source)

function createParamRecent(database: string, storeName: string) {
  const recent = createRecent<ParamFile, StoredFile, Omit<RecentFile, 'id'>>({
    database,
    storeName,
    pack: async ({ name, source, isNew, isDevice, history, defaults, custom }) => ({
      name,
      source,
      isNew,
      ...(isDevice && { isDevice }),
      ...(defaults && { defaults }),
      ...(custom?.size && { custom }),
      ...(history.past.length + history.future.length > 0 && { history }),
    }),
    content: ({ source, custom }) =>
      new TextEncoder().encode(custom ? source + JSON.stringify([...custom]) : source).buffer,
    isEdited: ({ history }) => history !== undefined,
    toItem: ({ name, source, savedAt, isNew, history }) => ({
      name,
      source,
      changes: history?.present,
      savedAt,
      isWork: isNew || history !== undefined,
    }),
    isSame: (a, b) => a.history === b.history && a.name === b.name,
    isRepeated,
  })

  return {
    ...recent,
    async load(id: string): Promise<ParamFile | null> {
      const stored = await recent.load(id)

      if (!stored) {
        return null
      }

      const { name, source, isNew, defaults, custom } = stored
      const { history = startHistory<Values>(new Map()) } = stored
      const isDevice = stored.isDevice ?? defaults !== undefined

      return { name, source, isNew, isDevice, history, defaults, custom }
    },
  }
}

export type ParamRecent = ReturnType<typeof createParamRecent>

export const recentLayouts = createParamRecent('osd-editor-layouts', 'recent-layouts')
export const recentParams = createParamRecent('osd-editor-params', 'recent-params')
