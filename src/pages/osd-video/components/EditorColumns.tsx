import type { CSSProperties, ReactNode } from 'react'

/** Controls next to a tall picture need more place than the picture. */
const MIN_COLUMN = '28rem'

/** The widths of the picture and its column, so that all fits the window. */
const pictureSize = (aspect: number, spaceBelow: string) =>
  ({
    '--space-below': spaceBelow,
    '--picture': `max(${MIN_COLUMN} * ${Math.min(1, aspect)}, (100svh - var(--space-below)) * ${aspect})`,
    '--column': `max(${MIN_COLUMN}, var(--picture))`,
  }) as CSSProperties

interface EditorColumnsProps {
  /** Of the picture. */
  aspect: number
  /** What is under the picture needs this height. */
  spaceBelow: string
  panel: ReactNode
  children: ReactNode
}

/** The picture with its controls, and the panel with the elements next to them. */
export function EditorColumns({ aspect, spaceBelow, panel, children }: EditorColumnsProps) {
  return (
    <main
      className="mx-auto transition-[--space-below] duration-200 ease-out px-4 py-4 sm:px-6 lg:max-w-[calc(var(--column)+38.5rem)]"
      style={pictureSize(aspect, spaceBelow)}
    >
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,var(--column))_minmax(19rem,1fr)] lg:items-start lg:gap-6">
        <div className="space-y-3">{children}</div>
        <div className="lg:sticky lg:top-18 lg:flex lg:h-[calc(100svh-5.5rem-1px)] lg:flex-col [&>*]:lg:h-full">
          {panel}
        </div>
      </div>
    </main>
  )
}
