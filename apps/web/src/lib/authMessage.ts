import type { TFunction } from 'i18next'
import type { AuthResult } from './auth'

/** Localized text for an auth outcome. Server or library text is never shown (ACC-6). */
export function authMessage(t: TFunction, result: AuthResult): string {
  return result.code ? t(`auth.err.${result.code}`) : t('auth.genericError')
}
