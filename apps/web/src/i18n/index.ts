import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import en from './locales/en/common.json'
import enScene from './locales/en/scene.json'
import taScene from './locales/ta/scene.json'
import { DEFAULT_LANGUAGE, isSupported, languageInfo } from './languages'

// English is bundled; every other language is a lazily loaded chunk (NFR-1).
const loaders = import.meta.glob(
  ['./locales/*/common.json', '!./locales/en/common.json'],
  { import: 'default' },
)

void i18n.use(initReactI18next).init({
  resources: {
    en: { common: en, scene: enScene },
    ta: { scene: taScene },
  },
  lng: DEFAULT_LANGUAGE,
  fallbackLng: DEFAULT_LANGUAGE,
  defaultNS: 'common',
  interpolation: { escapeValue: false },
})

/** Loads a language bundle, switches i18n, and sets <html lang/dir> + font (I18N-3, I18N-4). */
export async function loadLanguage(code: string): Promise<void> {
  const lng = isSupported(code) ? code : DEFAULT_LANGUAGE
  if (lng !== 'en' && !i18n.hasResourceBundle(lng, 'common')) {
    const load = loaders[`./locales/${lng}/common.json`]
    if (load) i18n.addResourceBundle(lng, 'common', await load(), true, true)
  }
  await i18n.changeLanguage(lng)
  if (typeof document !== 'undefined') {
    const info = languageInfo(lng)
    document.documentElement.lang = lng
    document.documentElement.dir = info.dir
    document.documentElement.style.setProperty('--font-ui', info.font)
  }
}

export default i18n
