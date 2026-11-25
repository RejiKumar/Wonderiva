import rawManifest from '../../../../content/scene.manifest.json'
import {
  sceneManifestSchema,
  sceneObjectSchema,
  type SceneObject,
} from './sceneSchema'

function formatIssues(
  source: unknown,
  issues: { path: readonly PropertyKey[]; message: string }[],
): string {
  const objects = (source as { objects?: { id?: unknown }[] } | null)?.objects
  return issues
    .map((issue) => {
      const index = typeof issue.path[1] === 'number' ? issue.path[1] : -1
      const entry = index >= 0 ? objects?.[index] : undefined
      const name =
        entry && typeof entry.id === 'string'
          ? `"${entry.id}"`
          : `objects[${index}]`
      const field = issue.path.slice(2).join('.') || '(root)'
      return `${name}: ${field} — ${issue.message}`
    })
    .join('; ')
}

function load(source: unknown, isDev: boolean): SceneObject[] {
  if (source == null) return []

  const parsed = sceneManifestSchema.safeParse(source)
  if (parsed.success) return parsed.data.objects

  if (isDev) {
    throw new Error(
      `Scene manifest invalid — ${formatIssues(source, parsed.error.issues)}`,
    )
  }

  console.warn(
    `Scene manifest invalid, dropping bad entries — ${formatIssues(source, parsed.error.issues)}`,
  )
  const objects = Array.isArray((source as { objects?: unknown }).objects)
    ? ((source as { objects: unknown[] }).objects ?? [])
    : []
  return objects.filter(
    (entry): entry is SceneObject => sceneObjectSchema.safeParse(entry).success,
  )
}

let cached: SceneObject[] | undefined

/**
 * Single access point for scene content. The shipped manifest is statically
 * imported (ships in the build ⇒ offline) and validated with zod on first
 * access. Dev fails loudly naming the bad entry; production drops invalid
 * entries with a warning; a missing source renders an empty list.
 *
 * `source`/`isDev` exist for tests — components call this with no arguments.
 */
export function getSceneManifest(source?: {
  raw?: unknown
  isDev?: boolean
}): SceneObject[] {
  if (source) return load(source.raw, source.isDev ?? true)
  cached ??= load(rawManifest, import.meta.env.DEV)
  return cached
}
