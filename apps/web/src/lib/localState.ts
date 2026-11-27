/** Device-local child state (reading progress, game results, playlist, preferences). Never sent to a server (SEC-2, SEC-6). */

const PREFIX = 'wonderiva.'

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

export function removeStored(key: string): void {
  try {
    window.localStorage.removeItem(PREFIX + key)
  } catch {
    /* storage unavailable: nothing was stored either */
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    /* storage unavailable (private mode / quota): the app keeps working without persistence */
  }
}

export interface Prefs {
  /** content-language filter; null = any (I18N-2: independent of interface language) */
  contentLang: string | null
  /** hide content whose minimum age is above this; null = no limit */
  maxAge: number | null
}
export const DEFAULT_PREFS: Prefs = { contentLang: null, maxAge: null }

export type Progress = {
  reading: Record<string, number>
  games: Record<string, { completed: boolean; best?: number }>
  playlist: string[]
}
export const EMPTY_PROGRESS: Progress = { reading: {}, games: {}, playlist: [] }
