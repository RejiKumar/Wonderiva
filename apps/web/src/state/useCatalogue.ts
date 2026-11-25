import { useParams } from 'react-router-dom'
import { localize, type Localized } from '../content/localize'
import type { ContentItem, ContentQuery } from '../content/types'
import { useAppState } from './AppState'
import { useData } from './DataContext'
import { useAsync, type AsyncState } from './useAsync'

export function useUiLang(): string {
  return useParams().ui ?? 'en'
}

/** Localize with [content-language preference, interface language] — separate inputs (I18N-2). */
export function useLocalize(): (item: ContentItem) => Localized {
  const ui = useUiLang()
  const { prefs } = useAppState()
  return (item) => localize(item, [prefs.contentLang ?? '', ui].filter(Boolean))
}

/** List content through the repository, applying the parent's max-age preference. */
export function useContentList(
  query: ContentQuery,
  key?: string,
): AsyncState<ContentItem[]> {
  const { repo } = useData()
  const { prefs } = useAppState()
  const k = `${JSON.stringify(query)}|${prefs.maxAge}|${repo ? 'r' : 'n'}|${key ?? ''}`
  return useAsync(async () => {
    if (!repo) throw new Error('no data source')
    const items = await repo.list(query)
    return prefs.maxAge === null
      ? items
      : items.filter((i) => i.ageMin <= (prefs.maxAge as number))
  }, k)
}
