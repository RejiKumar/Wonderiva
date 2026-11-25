import type { ContentItem, Translation } from './types'

export interface Localized {
  title: string
  description: string
  body: Translation['body']
  /** language actually shown */
  language: string
  /** true when `language` differs from the first requested one (I18N-5) */
  isFallback: boolean
}

/** Fallback chain: requested → base → English → original (I18N-5). */
export function chain(requested: string[], original: string): string[] {
  const out: string[] = []
  for (const r of requested) {
    if (!r) continue
    out.push(r)
    const base = r.split('-')[0]!
    if (base !== r) out.push(base)
  }
  out.push('en', original)
  return [...new Set(out)]
}

export function availableLanguages(item: ContentItem): string[] {
  return item.translations
    .filter((t) => t.status === 'complete')
    .map((t) => t.language)
}

/**
 * Pick the best translation. `preferred` is [contentLanguage?, interfaceLanguage]:
 * the content-language preference and the UI language are separate inputs (I18N-2).
 */
export function localize(item: ContentItem, preferred: string[]): Localized {
  const done = item.translations.filter((t) => t.status === 'complete')
  const pool = done.length ? done : item.translations
  const first = preferred.find(Boolean)
  for (const lang of chain(preferred, item.originalLanguage)) {
    const t = pool.find((x) => x.language === lang)
    if (t)
      return {
        title: t.title,
        description: t.description,
        body: t.body,
        language: t.language,
        isFallback: t.language !== first,
      }
  }
  const t = pool[0]
  if (!t)
    return {
      title: item.slug,
      description: '',
      body: null,
      language: item.originalLanguage,
      isFallback: true,
    }
  return {
    title: t.title,
    description: t.description,
    body: t.body,
    language: t.language,
    isFallback: true,
  }
}

export function mediaFor(
  item: ContentItem,
  kind: ContentItem['media'][number]['kind'],
  language?: string,
) {
  return item.media.filter(
    (m) =>
      m.kind === kind && (!language || !m.language || m.language === language),
  )
}
