import { readJson, removeStored, writeJson } from '../lib/localState'
import { isSupported } from './languages'

/**
 * The device copy of the account's language (ACC-10, D6): a language code and nothing else, used only until
 * the account has answered. Removed at sign-out.
 */
const KEY = 'uiLang'

export function readDeviceLanguage(): string | null {
  const stored = readJson<unknown>(KEY, null)
  return typeof stored === 'string' && isSupported(stored) ? stored : null
}

export function storeDeviceLanguage(language: string | null): void {
  if (language) writeJson(KEY, language)
  else removeStored(KEY)
}
