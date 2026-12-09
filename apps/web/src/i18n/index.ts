import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en/common.json'
import { DEFAULT_LANGUAGE, isSupported, languageInfo } from './languages'
import { bundleSource } from './bundles'
import { createLanguageController, type LanguageOutcome } from './controller'

void i18n.use(initReactI18next).init({
  resources: {
    en: { common: en },
  },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS: 'common',
  interpolation: { escapeValue: false },
})

/** Text, <html lang/dir> and font change together (I18N-3, I18N-4). */
function show(code: string) {
  // Synchronous: the bundle is already in memory.
  void i18n.changeLanguage(code)
  if (typeof document === 'undefined') return
  const info = languageInfo(code)
  document.documentElement.lang = code
  document.documentElement.dir = info.dir
  document.documentElement.style.setProperty('--font-ui', info.font)
}

export const languageController = createLanguageController(
  {
    isLoaded: (code) =>
      code === DEFAULT_LANGUAGE || i18n.hasResourceBundle(code, 'common'),
    load: (code) => bundleSource.load(code),
    add: (code, bundle) =>
      i18n.addResourceBundle(code, 'common', bundle, true, true),
    show,
  },
  DEFAULT_LANGUAGE,
)

// The built-in language is shown from the start, with its document attributes.
show(DEFAULT_LANGUAGE)

/** Asks for an interface language. An unsupported code means English (I18N-9). */
export const requestLanguage = (code: string, wanted?: () => boolean) =>
  languageController.request(
    isSupported(code) ? code : DEFAULT_LANGUAGE,
    wanted,
  )

export const loadLanguage = (code: string): Promise<LanguageOutcome> =>
  requestLanguage(code).done

/** Puts a fallback back on screen without replacing a newer choice or its failure notice (A-8). */
export const restoreLanguage = (code: string): Promise<LanguageOutcome> =>
  languageController.restore(isSupported(code) ? code : DEFAULT_LANGUAGE)

export default i18n
