/**
 * Manifest keys are written as `namespace.path.to.key` (e.g.
 * "scene.tree.label"). i18next wants `namespace:path.to.key`. This is the
 * single place that conversion happens.
 */
export function toI18nKey(key: string): string {
  const separator = key.indexOf('.')
  return separator === -1
    ? key
    : `${key.slice(0, separator)}:${key.slice(separator + 1)}`
}
