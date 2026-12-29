import type { Display } from '../osd/display'
import type { ElementModel, ElementState } from '../osd/model'
import type { Values } from '../values'

import { quote } from './nameBlock'
import type { RecordedElement } from './splitElements'

/** The usual place of an element, which is where it was recorded. */
export function placeOf({ cells }: RecordedElement, columns: number) {
  const positions = [...cells]

  return {
    x: positions.reduce((left, position) => Math.min(left, position % columns), columns),
    y: Math.floor(positions.reduce((first, position) => Math.min(first, position)) / columns),
  }
}

/** Only what differs from the recording is in the values. */
export function readElement(values: Values, element: RecordedElement, columns: number) {
  const { id } = element
  const usual = placeOf(element, columns)

  return {
    isEnabled: values.get(`${id}_ON`) !== 0,
    x: values.get(`${id}_X`) ?? usual.x,
    y: values.get(`${id}_Y`) ?? usual.y,
  }
}

/** The values of a recording without changes. */
export const recordedValues = (elements: RecordedElement[], columns: number): Values =>
  new Map(
    elements.flatMap((element) => {
      const { x, y } = placeOf(element, columns)

      return writeElement(element.id, { isEnabled: true, x, y })
    }),
  )

const writeElement = (id: string, { isEnabled, x, y }: ElementState): [string, number][] => [
  [`${id}_ON`, Number(isEnabled)],
  [`${id}_X`, x],
  [`${id}_Y`, y],
]

const GROUPS: { label: string; has: (element: RecordedElement) => boolean }[] = [
  { label: 'Elements', has: ({ isKnown }) => isKnown },
  { label: 'Texts', has: ({ isKnown, isScreen }) => !isKnown && !isScreen },
  { label: 'Whole screens', has: ({ isScreen }) => isScreen },
]

/** Elements with the same name are told apart by what they show. */
function labelsOf(elements: RecordedElement[]) {
  const isShared = (label: string) =>
    elements.filter((element) => element.label === label).length > 1

  return Object.fromEntries(
    elements.map(({ id, label, text }) => [
      id,
      isShared(label) && text ? `${label} ${quote(text)}` : label,
    ]),
  )
}

/** Lets the elements of a recorded screen be moved and hidden like those of a layout. */
export function createRecordedModel(elements: RecordedElement[], display: Display): ElementModel {
  const { columns, rows } = display
  const byId = new Map(elements.map((element) => [element.id, element]))
  const idsOf = (list: RecordedElement[]) => list.map(({ id }) => id)

  const elementOf = (values: Values, _: number, id: string) =>
    readElement(values, byId.get(id)!, columns)

  return {
    screens: [],
    maxColumn: columns - 1,
    maxRow: rows - 1,
    labels: labelsOf(elements),
    groups: GROUPS.map(({ label, has }) => ({ label, ids: idsOf(elements.filter(has)) })),
    background: new Set(idsOf(elements.filter(({ isDrawing }) => isDrawing))),
    fixed: new Set(idsOf(elements.filter(({ isScreen }) => isScreen))),
    looks: {},
    hasSharedPositions: false,
    elements: idsOf(elements),
    hasInternalIds: true,
    nameOf: () => 'From the recording',
    elementOf,
    changeElement: (values, screen, id, change) =>
      writeElement(id, { ...elementOf(values, screen, id), ...change }),
    *drawSamples(values) {
      yield elements.map((element) => {
        const usual = placeOf(element, columns)
        const { x, y } = readElement(values, element, columns)

        // Any character marks the places as taken.
        const writes = [...element.cells].map((position) => ({
          x: (position % columns) + x - usual.x,
          y: Math.floor(position / columns) + y - usual.y,
          page: 0,
          text: '#',
        }))

        return { id: element.id, writes }
      })
    },
  }
}
