import { useTranslation } from 'react-i18next'
import { useHeldChoice } from '../components/useHeldChoice'
import { LANGUAGES } from '../i18n/languages'
import { selectorValue, useLanguageState } from '../i18n/useLanguageState'

/** The header's interface language selector: a native select that holds a key's change until it is confirmed. */
export default function InterfaceLanguageSelect({
  onChoose,
}: {
  onChoose: (language: string) => void
}) {
  const { t } = useTranslation()
  const language = useLanguageState()
  const choice = useHeldChoice(selectorValue(language), onChoose)

  return (
    <div className="wv-langselect" {...choice.group}>
      <label htmlFor="ui-lang">{t('nav.interfaceLanguage')}</label>
      <select
        {...choice.select}
        id="ui-lang"
        className="wv-select"
        data-language-control
        aria-busy={language.status === 'loading'}
        data-testid="ui-language"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code} lang={l.code}>
            {l.native}
          </option>
        ))}
      </select>
      {choice.held !== null && (
        <button
          {...choice.button}
          type="button"
          className="wv-btn wv-btn--small"
          data-testid="ui-language-apply"
        >
          {t('nav.applyLanguage')}
        </button>
      )}
    </div>
  )
}
