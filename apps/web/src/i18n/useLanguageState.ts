import { useSyncExternalStore } from 'react'
import { languageController } from './index'
import type { LanguageState } from './controller'

export function useLanguageState(): LanguageState {
  return useSyncExternalStore(
    languageController.subscribe,
    languageController.getState,
  )
}

/** What a language selector shows: the choice while it downloads, otherwise the language in use. */
export const selectorValue = (state: LanguageState) =>
  state.status === 'loading' ? state.requested : state.shown
