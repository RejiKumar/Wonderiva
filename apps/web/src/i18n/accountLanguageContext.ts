import { createContext, useContext } from 'react'

export interface SaveStatus {
  language: string
  result: 'saved' | 'failed'
}

export interface AccountLanguage {
  /** The outcome of the latest save. */
  saveStatus: SaveStatus | null
  clearSaveStatus: () => void
  /** A grown-up's choice: show it, then save it (ACC-4, I18N-9 A-8). */
  choose: (language: string) => Promise<void>
  /** "Try again" on the grown-up screens: a failed choice is chosen again, so it is also saved. */
  retryLanguage: (language: string) => void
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
