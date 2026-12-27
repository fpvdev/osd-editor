type Value = string | number | boolean | null | undefined | object

/** Lists every value as "path value", such as "sticks.roll 0.5". */
export function flatten(value: Value, path = ''): string[] {
  if (value === null || value === undefined) {
    return []
  }

  if (typeof value === 'object') {
    return Object.entries(value).flatMap(([name, item]) =>
      flatten(item, path ? `${path}.${name}` : name),
    )
  }

  return [`${path} ${typeof value === 'boolean' ? Number(value) : value}`]
}
