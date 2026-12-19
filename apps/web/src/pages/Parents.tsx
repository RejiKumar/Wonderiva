import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { LANGUAGES } from '../i18n/languages'
import { AGE_BANDS } from '../lib/ageBands'
import { useSeo } from '../lib/seo'
import { useAppState } from '../state/AppState'
import { useAccess } from '../state/subscription'
import { useUiLang } from '../state/useCatalogue'
import { ParentGate } from '../ui/ParentGate'

function Block({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="wv-panel">
      <h2>{title}</h2>
      <ul className="wv-steps">
        {items.map((i) => (
          <li key={i}>{i}</li>
        ))}
      </ul>
    </section>
  )
}

export default function Parents() {
  const { t } = useTranslation()
  const ui = useUiLang()
  const { prefs, setPrefs } = useAppState()
  const [open, setOpen] = useState(false)
  const { mode } = useAccess()
  useSeo({
    title: t('parents.title'),
    description: t('parents.intro'),
    path: '/parents',
    ui,
  })
  return (
    <div className="wv-detail">
      <h1 className="wv-h2" style={{ fontSize: 'var(--text-2xl)' }}>
        {t('parents.title')}
      </h1>
      <p className="wv-lead">{t('parents.intro')}</p>
      <Block
        title={t('parents.safetyTitle')}
        items={[
          t('parents.safety1'),
          t('parents.safety2'),
          t('parents.safety3'),
        ]}
      />
      <Block
        title={t('parents.privacyTitle')}
        items={[
          t('parents.privacy1'),
          t('parents.privacy2'),
          t('parents.privacy3'),
          t('parents.privacy4'),
        ]}
      />
      <Block
        title={t('parents.howTitle')}
        items={[t('parents.how1'), t('parents.how2'), t('parents.how3')]}
      />
      {!open ? (
        <ParentGate onPass={() => setOpen(true)} />
      ) : (
        <section className="wv-panel" data-testid="parent-settings">
          <h2>{t('parents.settingsTitle')}</h2>
          <div className="wv-controls" style={{ justifyContent: 'flex-start' }}>
            <label className="wv-field">
              {t('parents.maxAge')}
              <select
                className="wv-select"
                data-testid="max-age"
                value={prefs.maxAge ?? ''}
                onChange={(e) =>
                  setPrefs({
                    maxAge: e.target.value ? Number(e.target.value) : null,
                  })
                }
              >
                <option value="">{t('parents.noLimit')}</option>
                {AGE_BANDS.map((b) => (
                  <option key={b.id} value={b.max}>
                    {t('common.ages', { min: b.min, max: b.max })}
                  </option>
                ))}
              </select>
            </label>
            <label className="wv-field">
              {t('parents.contentLang')}
              <select
                className="wv-select"
                value={prefs.contentLang ?? ''}
                onChange={(e) =>
                  setPrefs({ contentLang: e.target.value || null })
                }
              >
                <option value="">{t('filters.anyLanguage')}</option>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code} lang={l.code}>
                    {l.native}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {mode === 'test' ? (
            <>
              <h2>{t('plus.name')}</h2>
              <p>{t('plus.parentsLead')}</p>
              <Link className="wv-btn" to="/parent" data-testid="manage-plus">
                {t('plus.manage')}
              </Link>
            </>
          ) : null}
          <h2>{t('nav.parentArea')}</h2>
          <p>{t('parents.accountLead')}</p>
          <Link className="wv-btn" to="/parent">
            {t('parents.account')}
          </Link>
        </section>
      )}
    </div>
  )
}
