import { z } from 'zod'

/** One tappable scene object. All copy comes from locales via `*Key`. */
export const sceneObjectSchema = z.object({
  id: z.string().min(1),
  labelKey: z.string().min(1),
  noteKey: z.string().min(1),
  animation: z.string().min(1),
  art: z.string().min(1),
  position: z.object({ x: z.number(), y: z.number() }),
  size: z.object({ w: z.number().positive(), h: z.number().positive() }),
  /** Route to open on activation; `null` means "note only" until the
   *  content change fills it in. */
  target: z.string().nullable(),
})

export const sceneManifestSchema = z.object({
  version: z.literal(1),
  objects: z.array(sceneObjectSchema),
})

export type SceneObject = z.infer<typeof sceneObjectSchema>
export type SceneManifest = z.infer<typeof sceneManifestSchema>
