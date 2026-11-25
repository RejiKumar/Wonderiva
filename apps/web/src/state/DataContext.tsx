import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { getSupabase, supabaseConfigured } from '../lib/supabase'
import type { AdminRepository } from '../content/admin'
import { createSupabaseAdmin } from '../content/supabaseAdmin'
import { createSupabaseRepository } from '../content/supabaseRepository'
import type { ContentRepository } from '../content/types'

export type DataSource = 'supabase' | 'local' | 'unconfigured'
export interface DataValue {
  source: DataSource
  repo: ContentRepository | null
  admin: AdminRepository | null
}

const Ctx = createContext<DataValue>({
  source: 'unconfigured',
  repo: null,
  admin: null,
})

/**
 * Chooses the data source. Production: Supabase. VITE_DATA_SOURCE=local runs the real SQL in
 * in-browser Postgres for development/e2e (the local chunk is tree-shaken from other builds).
 */
export function DataProvider({
  children,
  value,
}: {
  children: ReactNode
  value?: DataValue
}) {
  const [state, setState] = useState<DataValue | null>(value ?? null)

  useEffect(() => {
    if (value) return
    let cancelled = false
    ;(async () => {
      let next: DataValue
      if (import.meta.env.VITE_DATA_SOURCE === 'local') {
        const m = await import('../content/localRepository')
        next = {
          source: 'local',
          repo: m.createLocalRepository(),
          admin: m.createLocalAdmin(),
        }
      } else if (supabaseConfigured) {
        const client = getSupabase()
        next = {
          source: 'supabase',
          repo: createSupabaseRepository(client),
          admin: createSupabaseAdmin(client),
        }
      } else {
        next = { source: 'unconfigured', repo: null, admin: null }
      }
      if (!cancelled) setState(next)
    })()
    return () => {
      cancelled = true
    }
  }, [value])

  if (!state) return null
  return <Ctx.Provider value={state}>{children}</Ctx.Provider>
}

export function useData(): DataValue {
  return useContext(Ctx)
}
