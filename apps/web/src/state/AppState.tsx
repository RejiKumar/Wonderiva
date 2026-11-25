import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import {
  DEFAULT_PREFS,
  EMPTY_PROGRESS,
  readJson,
  writeJson,
  type Prefs,
  type Progress,
} from '../lib/localState'

interface AppStateValue {
  prefs: Prefs
  setPrefs: (patch: Partial<Prefs>) => void
  progress: Progress
  setReadingPage: (slug: string, page: number) => void
  setGameResult: (
    slug: string,
    result: { completed: boolean; best?: number },
  ) => void
  togglePlaylist: (slug: string) => void
}

const Ctx = createContext<AppStateValue | null>(null)

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefsState] = useState<Prefs>(() => ({
    ...DEFAULT_PREFS,
    ...readJson<Partial<Prefs>>('prefs', {}),
  }))
  const [progress, setProgress] = useState<Progress>(() => ({
    ...EMPTY_PROGRESS,
    ...readJson<Partial<Progress>>('progress', {}),
  }))

  const setPrefs = useCallback((patch: Partial<Prefs>) => {
    setPrefsState((p) => {
      const next = { ...p, ...patch }
      writeJson('prefs', next)
      return next
    })
  }, [])

  const update = useCallback((fn: (p: Progress) => Progress) => {
    setProgress((p) => {
      const next = fn(p)
      writeJson('progress', next)
      return next
    })
  }, [])

  const value = useMemo<AppStateValue>(
    () => ({
      prefs,
      setPrefs,
      progress,
      setReadingPage: (slug, page) =>
        update((p) => ({ ...p, reading: { ...p.reading, [slug]: page } })),
      setGameResult: (slug, result) =>
        update((p) => {
          const prev = p.games[slug]
          const best =
            result.best !== undefined && prev?.best !== undefined
              ? Math.min(prev.best, result.best)
              : (result.best ?? prev?.best)
          return {
            ...p,
            games: {
              ...p.games,
              [slug]: {
                completed: result.completed || !!prev?.completed,
                best,
              },
            },
          }
        }),
      togglePlaylist: (slug) =>
        update((p) => ({
          ...p,
          playlist: p.playlist.includes(slug)
            ? p.playlist.filter((s) => s !== slug)
            : [...p.playlist, slug],
        })),
    }),
    [prefs, setPrefs, progress, update],
  )
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useAppState(): AppStateValue {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAppState outside AppStateProvider')
  return v
}
