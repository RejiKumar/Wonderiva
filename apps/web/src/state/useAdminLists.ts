import type { Category, Country } from '../content/types'
import { useData } from './DataContext'
import { useAsync, type AsyncState } from './useAsync'

export interface AdminLists {
  countries: Country[]
  categories: Category[]
}

/** The countries and categories staff can choose from (CMS-1, CAT-1). Read with the public read policy. */
export function useAdminLists(): AsyncState<AdminLists> {
  const { repo } = useData()
  return useAsync<AdminLists>(
    async () =>
      repo
        ? {
            countries: await repo.countries(),
            categories: await repo.categories(),
          }
        : { countries: [], categories: [] },
    `admin-lists|${repo ? 'repo' : 'none'}`,
  )
}
