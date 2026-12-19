export const CONTENT_TYPES = [
  'story',
  'song',
  'video',
  'game',
  'discovery',
  'activity',
  'memory',
] as const
export type ContentType = (typeof CONTENT_TYPES)[number]
export type TranslationStatus = 'draft' | 'review' | 'complete'
export type PublishStatus = 'draft' | 'review' | 'published' | 'archived'

export interface Translation {
  language: string
  title: string
  description: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: Record<string, any> | null
  status: TranslationStatus
}

export interface MediaAsset {
  id: string
  kind: 'image' | 'audio' | 'video' | 'subtitle' | 'lyrics'
  language: string | null
  url: string
  mime: string | null
  label: string | null
}

export interface ContentItem {
  id: string
  slug: string
  contentType: ContentType
  categorySlug: string | null
  originalLanguage: string
  countryCode: string | null
  cultureSlug: string | null
  ageMin: number
  ageMax: number
  durationSec: number | null
  thumbnailUrl: string | null
  gameKind: 'memory' | 'sequence' | 'counting' | null
  status: PublishStatus
  featured: boolean
  isSample: boolean
  /** `premium` items are part of the subscription; with billing off they open like the rest */
  access: 'free' | 'premium'
  publishedAt: string | null
  translations: Translation[]
  media: MediaAsset[]
  topics: string[]
}

export interface Country {
  code: string
  name: string
  region: string
}
export interface Category {
  slug: string
  contentType: ContentType
  name: string
}

export interface ContentQuery {
  q?: string
  types?: ContentType[]
  /** content-language filter — independent of UI language (I18N-2) */
  contentLang?: string | null
  country?: string | null
  category?: string | null
  age?: number | null
  /** age-band overlap filter (AGE-1): items whose age range overlaps [ageMin, ageMax] */
  ageMin?: number | null
  ageMax?: number | null
  sort?: 'newest' | 'featured' | 'shortest'
  limit?: number
  offset?: number
  featuredOnly?: boolean
}

/** All data access goes through this contract (architecture.md). */
export interface ContentRepository {
  list(query: ContentQuery): Promise<ContentItem[]>
  get(slug: string): Promise<ContentItem | null>
  related(item: ContentItem, limit?: number): Promise<ContentItem[]>
  countries(): Promise<Country[]>
  categories(type?: ContentType): Promise<Category[]>
  /** distinct languages with at least one complete translation for the given types */
  contentLanguages(types?: ContentType[]): Promise<string[]>
}
