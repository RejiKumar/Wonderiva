import { createContext, useContext } from 'react'

export interface SaveStatus {
  language: string
  result: 'saved' | 'failed'
}

/** Reading the saved language of the signed-in account. `idle`: nobody is signed in. */
export type ReadState = 'idle' | 'loading' | 'ready' | 'failed'

export interface AccountLanguage {
  read: ReadState
  retryRead: () => void
  /** What the grown-up screens should show (D3). */
  target: string
  /** Changes when those screens must be put back on `target` although it reads the same. */
  restore: number
  /** Where `/` leads (D3). */
  start: string
  /** True once it is known who is signed in and what that account holds, or that it cannot be known. */
  settled: boolean
  /** The outcome of the latest save. */
  saveStatus: SaveStatus | null
  clearSaveStatus: () => void
  /** A grown-up's choice: show it, then save it (ACC-4, I18N-9 A-8). */
  choose: (language: string) => Promise<void>
  /** "Try again" on the grown-up screens: a failed choice is chosen again, so it is also saved. */
  retryLanguage: (language: string) => void
  /** True while a choice is downloading: nothing else may ask for a language. */
  isChoosing: () => boolean
  /** The grown-up screens have been left. */
  leave: () => void
}

export const AccountLanguageContext = createContext<AccountLanguage | null>(
  null,
)

export function useAccountLanguage(): AccountLanguage {
  const value = useContext(AccountLanguageContext)
  if (!value)
    throw new Error('useAccountLanguage outside AccountLanguageProvider')
  return value
}
