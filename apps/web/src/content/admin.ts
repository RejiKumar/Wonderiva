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

/**
 * Thumbnails are images served by this site or by the project media bucket (the page policy only lets the
 * site and *.supabase.co load images, so any other address would show nothing). The media bucket refuses SVG
 * (migration 20261125120000: SVG can carry script), so a bucket address may not end in .svg (D-067, owner
 * decision 2026-12-09). The site's own files ship with the build and may be SVG.
 */
const SITE_THUMB_RE = /^\/(?!\/)[^\s?#]+\.(png|jpe?g|webp|svg)$/i
const BUCKET_THUMB_RE =
  /^https:\/\/[a-z0-9-]+\.supabase\.co\/storage\/v1\/object\/public\/media\/[^\s?#]+\.(png|jpe?g|webp)$/i
export const isThumbnailUrl = (url: string): boolean =>
  SITE_THUMB_RE.test(url) || BUCKET_THUMB_RE.test(url)

export interface MetaInput {
  ageMin: number
  ageMax: number
  thumbnailUrl: string
}

/**
 * Age range and thumbnail of an item (CMS-1, CMS-4). A thumbnail may be empty only while the item is not
 * published: the database checks it when an item is published, not when it is edited afterwards.
 */
export function validateMeta(
  i: MetaInput,
  opts: { thumbnailRequired?: boolean } = {},
): FieldErrors {
  const e: FieldErrors = {}
  if (
    !Number.isInteger(i.ageMin) ||
    !Number.isInteger(i.ageMax) ||
    i.ageMin < 0 ||
    i.ageMax > 18 ||
    i.ageMin > i.ageMax
  )
    e.age = 'age'
  const url = i.thumbnailUrl.trim()
  if (url ? !isThumbnailUrl(url) : opts.thumbnailRequired)
    e.thumbnailUrl = 'url'
  return e
}

export type MetaPatch = Partial<
  Pick<
    NewItemInput,
    'thumbnailUrl' | 'ageMin' | 'ageMax' | 'categorySlug' | 'countryCode'
  >
>

export function validateNewItem(i: NewItemInput): FieldErrors {
  const e = validateMeta(i)
  if (!SLUG_RE.test(i.slug)) e.slug = 'slug'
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
  /** Changes only the fields present, in one write: a failure leaves every field as it was. */
  updateMeta(id: string, patch: MetaPatch): Promise<void>
  upsertTranslation(id: string, t: Translation): Promise<void>
  addMedia(id: string, m: MediaInput): Promise<void>
  removeMedia(mediaId: string): Promise<void>
  setStatus(id: string, status: PublishStatus): Promise<void>
  setFeatured(id: string, featured: boolean): Promise<void>
}
