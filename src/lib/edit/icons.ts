export type IconNode = [tag: string, attributes: Record<string, string>][]
export type IconSet = Record<string, IconNode>

let icons: Promise<IconSet> | undefined

/** The library is large, so it is fetched only when something needs it. */
export function loadIcons(): Promise<IconSet> {
  icons ??= import('lucide-static/icon-nodes.json').then(
    (module) => module.default as unknown as IconSet,
  )

  icons.catch(() => (icons = undefined))

  return icons
}

export const ICON_SIZE = 24

const cache = new WeakMap<IconNode, Path2D>()

function toPath(node: IconNode): Path2D {
  const path = new Path2D()

  for (const [tag, attributes] of node) {
    const number = (name: string) => Number(attributes[name] ?? 0)

    if (tag === 'path') {
      path.addPath(new Path2D(attributes.d))
    } else if (tag === 'circle' || tag === 'ellipse') {
      const radiusX = number(tag === 'circle' ? 'r' : 'rx')
      const radiusY = number(tag === 'circle' ? 'r' : 'ry')

      path.moveTo(number('cx') + radiusX, number('cy'))
      path.ellipse(number('cx'), number('cy'), radiusX, radiusY, 0, 0, 2 * Math.PI)
    } else if (tag === 'rect') {
      path.roundRect(
        number('x'),
        number('y'),
        number('width'),
        number('height'),
        number('rx') || number('ry'),
      )
    } else if (tag === 'line') {
      path.moveTo(number('x1'), number('y1'))
      path.lineTo(number('x2'), number('y2'))
    } else {
      path.addPath(new Path2D(`M${attributes.points}${tag === 'polygon' ? 'Z' : ''}`))
    }
  }

  return path
}

/** Strokes the icon in the 24x24 box it was designed for. */
export function strokeIcon(context: CanvasRenderingContext2D, node: IconNode, lineWidth = 2) {
  let path = cache.get(node)

  if (!path) {
    path = toPath(node)
    cache.set(node, path)
  }

  context.lineWidth = lineWidth
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.stroke(path)
}
