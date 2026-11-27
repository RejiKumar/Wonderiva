import type { TFunction } from 'i18next'
import type { AuthResult } from './auth'

/** Localized text for an auth outcome; falls back to the library message, then a generic error. */
export function authMessage(t: TFunction, result: AuthResult): string {
  if (result.code) return t(`auth.err.${result.code}`)
  return result.message ?? t('auth.genericError')
}
