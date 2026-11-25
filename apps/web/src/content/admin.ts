import type {
  ContentItem,
  ContentType,
  PublishStatus,
  Translation,
} from './types'

/** Input validation for CMS forms (SEC-4, CMS-4). Mirrors DB constraints; the DB remains the final authority. */
export interface FieldErrors {
  [field: string]: string
}

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
export const URL_RE = /^(https?:\/\/|\/)[^\s]*$/i

export interface NewItemInput {
  slug: string
  contentType: ContentType
  originalLanguage: string
  ageMin: number
  ageMax: number
  thumbnailUrl: string
  categorySlug: string | null
  countryCode: string | null
}

export function validateNewItem(i: NewItemInput): FieldErrors {
  const e: FieldErrors = {}
  if (!SLUG_RE.test(i.slug)) e.slug = 'slug'
  if (
    !Number.isInteger(i.ageMin) ||
    !Number.isInteger(i.ageMax) ||
    i.ageMin < 0 ||
    i.ageMax > 18 ||
    i.ageMin > i.ageMax
  )
    e.age = 'age'
  if (i.thumbnailUrl && !URL_RE.test(i.thumbnailUrl)) e.thumbnailUrl = 'url'
  return e
}

export function validateTranslation(
  t: Pick<Translation, 'title' | 'description'>,
): FieldErrors {
  const e: FieldErrors = {}
  const title = t.title.trim()
  if (title.length < 1 || title.length > 200) e.title = 'title'
  if (t.description.length > 2000) e.description = 'description'
  return e
}

export function validateMedia(m: { url: string }): FieldErrors {
  return URL_RE.test(m.url) ? {} : { url: 'url' }
}

/** Allowed workflow moves (mirrors the DB trigger; used to render only valid buttons). */
export const TRANSITIONS: Record<PublishStatus, PublishStatus[]> = {
  draft: ['review', 'archived'],
  review: ['draft', 'published', 'archived'],
  published: ['draft', 'archived'],
  archived: ['draft'],
}

export interface MediaInput {
  kind: 'image' | 'audio' | 'video' | 'subtitle' | 'lyrics'
  language: string | null
  url: string
  mime: string | null
  label: string | null
}

export interface AdminRepository {
  list(filter: {
    status?: PublishStatus | null
    type?: ContentType | null
    q?: string
  }): Promise<ContentItem[]>
  create(input: NewItemInput): Promise<ContentItem>
  updateMeta(
    id: string,
    patch: Partial<
      Pick<
        NewItemInput,
        'thumbnailUrl' | 'ageMin' | 'ageMax' | 'categorySlug' | 'countryCode'
      >
    >,
  ): Promise<void>
  upsertTranslation(id: string, t: Translation): Promise<void>
  addMedia(id: string, m: MediaInput): Promise<void>
  removeMedia(mediaId: string): Promise<void>
  setStatus(id: string, status: PublishStatus): Promise<void>
  setFeatured(id: string, featured: boolean): Promise<void>
}
