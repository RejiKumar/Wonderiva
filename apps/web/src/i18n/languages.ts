/** Language registry (I18N-1, I18N-4). Adding a language = one entry here + a locale folder + a DB row. */
export interface LanguageInfo {
  code: string
  native: string
  dir: 'ltr' | 'rtl'
  /** CSS font stack for this script (system/Noto fallbacks keep first load small). */
  font: string
  /** BCP-47 tag for Intl and speech synthesis. */
  speech: string
}

export const LANGUAGES: LanguageInfo[] = [
  {
    code: 'en',
    native: 'English',
    dir: 'ltr',
    font: "'Baloo Thambi 2', system-ui, sans-serif",
    speech: 'en-US',
  },
  {
    code: 'ta',
    native: 'தமிழ்',
    dir: 'ltr',
    font: "'Baloo Thambi 2', 'Noto Sans Tamil', 'Latha', sans-serif",
    speech: 'ta-IN',
  },
  {
    code: 'ml',
    native: 'മലയാളം',
    dir: 'ltr',
    font: "'Noto Sans Malayalam', 'Kartika', sans-serif",
    speech: 'ml-IN',
  },
  {
    code: 'hi',
    native: 'हिन्दी',
    dir: 'ltr',
    font: "'Noto Sans Devanagari', 'Mangal', sans-serif",
    speech: 'hi-IN',
  },
  {
    code: 'ar',
    native: 'العربية',
    dir: 'rtl',
    font: "'Noto Naskh Arabic', 'Tahoma', sans-serif",
    speech: 'ar-SA',
  },
  {
    code: 'es',
    native: 'Español',
    dir: 'ltr',
    font: "'Baloo Thambi 2', system-ui, sans-serif",
    speech: 'es-ES',
  },
  {
    code: 'fr',
    native: 'Français',
    dir: 'ltr',
    font: "'Baloo Thambi 2', system-ui, sans-serif",
    speech: 'fr-FR',
  },
  {
    code: 'ja',
    native: '日本語',
    dir: 'ltr',
    font: "'Noto Sans JP', 'Hiragino Sans', 'Yu Gothic', sans-serif",
    speech: 'ja-JP',
  },
  {
    code: 'zh',
    native: '中文',
    dir: 'ltr',
    font: "'Noto Sans SC', 'PingFang SC', 'Microsoft YaHei', sans-serif",
    speech: 'zh-CN',
  },
]

export const DEFAULT_LANGUAGE = 'en'
export const isSupported = (code: string | undefined | null): code is string =>
  !!code && LANGUAGES.some((l) => l.code === code)
export const languageInfo = (code: string): LanguageInfo =>
  LANGUAGES.find((l) => l.code === code) ?? LANGUAGES[0]!

/** Choose a UI language from navigator preferences; falls back to English. */
export function detectLanguage(
  preferred: readonly string[] = typeof navigator === 'undefined'
    ? []
    : navigator.languages,
): string {
  for (const p of preferred) {
    const base = p.toLowerCase().split('-')[0]
    if (isSupported(base)) return base
  }
  return DEFAULT_LANGUAGE
}
