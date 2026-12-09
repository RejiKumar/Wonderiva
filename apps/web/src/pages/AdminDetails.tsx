import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import {
  isThumbnailUrl,
  validateMeta,
  type AdminRepository,
  type FieldErrors,
  type MetaPatch,
} from '../content/admin'
import type { ContentItem, ContentType } from '../content/types'
import { countryName, flagEmoji } from '../lib/sections'
import { useUiLang } from '../state/useCatalogue'
import type { AsyncState } from '../state/useAsync'
import type { AdminLists } from '../state/useAdminLists'

/** Category and country choices, shared by the create form and the details form (CMS-1, CAT-1). */
export function CategoryCountryFields({
  type,
  category,
  country,
  onCategory,
  onCountry,
  lists,
  testIdPrefix,
}: {
  type: ContentType
  category: string
  country: string
  onCategory: (slug: string) => void
  onCountry: (code: string) => void
  lists: AsyncState<AdminLists>
  testIdPrefix: string
}) {
  const { t } = useTranslation()
  const ui = useUiLang()
  const categories = (lists.data?.categories ?? []).filter(
    (c) => c.contentType === type,
  )
  const countries = lists.data?.countries ?? []
  // A value the item already has stays selectable even when the list does not offer it (for example a
  // category of another type), so opening the form never silently drops it.
  const keepCategory = category && !categories.some((c) => c.slug === category)
  const keepCountry = country && !countries.some((c) => c.code === country)
  const waiting = lists.loading || lists.error
  return (
    <>
      <label className="wv-field">
        {t('admin.category')}
        <select
          className="wv-select"
          value={category}
          disabled={waiting}
          onChange={(e) => onCategory(e.target.value)}
          data-testid={`${testIdPrefix}-category`}
        >
          <option value="">{t('admin.none')}</option>
          {keepCategory ? <option value={category}>{category}</option> : null}
          {categories.map((c) => (
            <option key={c.slug} value={c.slug}>
              {t(`cat.${c.slug}`, { defaultValue: c.name })}
            </option>
          ))}
        </select>
      </label>
      <label className="wv-field">
        {t('admin.country')}
        <select
          className="wv-select"
          value={country}
          disabled={waiting}
          onChange={(e) => onCountry(e.target.value)}
          data-testid={`${testIdPrefix}-country`}
        >
          <option value="">{t('admin.none')}</option>
          {keepCountry ? <option value={country}>{country}</option> : null}
          {countries.map((c) => (
            <option key={c.code} value={c.code}>
              {flagEmoji(c.code)} {countryName(c.code, ui, c.name)}
            </option>
          ))}
        </select>
      </label>
      {lists.error ? (
        <p role="alert" className="wv-status--error" data-testid="lists-failed">
          {t('admin.listsFailed')}{' '}
          <button
            type="button"
            className="wv-btn wv-btn--small"
            onClick={lists.reload}
          >
            {t('common.retry')}
          </button>
        </p>
      ) : null}
    </>
  )
}

/** Says what is wrong with the age range and the thumbnail, next to the fields (not only "fix the fields"). */
export function MetaMessages({
  errors,
  thumbnail,
  idPrefix,
}: {
  errors: FieldErrors
  thumbnail: string
  idPrefix: string
}) {
  const { t } = useTranslation()
  return (
    <>
      {errors.age ? (
        <p
          role="alert"
          className="wv-status--error"
          id={`${idPrefix}-age-error`}
        >
          {t('admin.err.age')}
        </p>
      ) : null}
      {errors.thumbnailUrl ? (
        <p
          role="alert"
          className="wv-status--error"
          id={`${idPrefix}-thumb-error`}
        >
          {thumbnail.trim()
            ? t('admin.err.thumbnail')
            : t('admin.err.thumbnailRequired')}
        </p>
      ) : null}
    </>
  )
}

/**
 * Edits the category, country, age range and thumbnail of an existing item (CMS-1). It starts from the
 * item's stored values and sends only what changed, in one request: a refused save changes nothing, and what
 * was typed stays in the form. The parent remounts it (by key) when the stored values change, so the form
 * always shows what was read back.
 */
export function DetailsForm({
  item,
  admin,
  lists,
  onSaved,
  onMessage,
}: {
  item: ContentItem
  admin: AdminRepository
  lists: AsyncState<AdminLists>
  onSaved: () => void
  onMessage: (m: { ok: boolean; text: string }) => void
}) {
  const { t } = useTranslation()
  const [ageMin, setAgeMin] = useState(String(item.ageMin))
  const [ageMax, setAgeMax] = useState(String(item.ageMax))
  const [thumb, setThumb] = useState(item.thumbnailUrl ?? '')
  const [category, setCategory] = useState(item.categorySlug ?? '')
  const [country, setCountry] = useState(item.countryCode ?? '')
  const [errors, setErrors] = useState<FieldErrors>({})
  const [failedImage, setFailedImage] = useState('')
  const [busy, setBusy] = useState(false)

  const typed = thumb.trim()
  const changedThumb = typed !== (item.thumbnailUrl ?? '')
  const showNew = changedThumb && isThumbnailUrl(typed)

  async function save(e: FormEvent) {
    e.preventDefault()
    // Number('') is 0, and an empty field is not an age.
    const input = {
      ageMin: ageMin.trim() === '' ? NaN : Number(ageMin),
      ageMax: ageMax.trim() === '' ? NaN : Number(ageMax),
      thumbnailUrl: thumb,
    }
    const found = validateMeta(input, {
      thumbnailRequired: item.status === 'published',
    })
    setErrors(found)
    if (Object.keys(found).length)
      return onMessage({ ok: false, text: t('admin.invalid') })
    const patch: MetaPatch = {}
    if (input.ageMin !== item.ageMin) patch.ageMin = input.ageMin
    if (input.ageMax !== item.ageMax) patch.ageMax = input.ageMax
    if (changedThumb) patch.thumbnailUrl = typed
    if ((category || null) !== item.categorySlug)
      patch.categorySlug = category || null
    if ((country || null) !== item.countryCode)
      patch.countryCode = country || null
    if (!Object.keys(patch).length)
      return onMessage({ ok: true, text: t('admin.noChanges') })
    setBusy(true)
    try {
      await admin.updateMeta(item.id, patch)
      onMessage({ ok: true, text: t('admin.saved') })
      onSaved()
    } catch (err) {
      onMessage({
        ok: false,
        text: err instanceof Error ? err.message : String(err),
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      onSubmit={(e) => void save(e)}
      // validateMeta decides, so every refusal gets the same written message next to the field; the browser's
      // own tooltip (unlocalised, not always announced) would otherwise block the submit first.
      noValidate
      className="wv-detail"
      style={{ padding: 0 }}
      aria-label={t('admin.details')}
      data-testid="details-form"
    >
      <h3>{t('admin.details')}</h3>
      <div className="wv-controls" style={{ justifyContent: 'flex-start' }}>
        <CategoryCountryFields
          type={item.contentType}
          category={category}
          country={country}
          onCategory={setCategory}
          onCountry={setCountry}
          lists={lists}
          testIdPrefix="details"
        />
        <label className="wv-field">
          {t('admin.ageMin')}
          <input
            className="wv-input"
            type="number"
            min={0}
            max={18}
            value={ageMin}
            onChange={(e) => setAgeMin(e.target.value)}
            aria-invalid={!!errors.age}
            aria-describedby={errors.age ? 'details-age-error' : undefined}
            data-testid="details-age-min"
          />
        </label>
        <label className="wv-field">
          {t('admin.ageMax')}
          <input
            className="wv-input"
            type="number"
            min={0}
            max={18}
            value={ageMax}
            onChange={(e) => setAgeMax(e.target.value)}
            aria-invalid={!!errors.age}
            aria-describedby={errors.age ? 'details-age-error' : undefined}
            data-testid="details-age-max"
          />
        </label>
        <label className="wv-field">
          {t('admin.thumbnail')}
          <input
            className="wv-input"
            value={thumb}
            onChange={(e) => setThumb(e.target.value)}
            aria-invalid={!!errors.thumbnailUrl}
            aria-describedby={
              errors.thumbnailUrl ? 'details-thumb-error' : undefined
            }
            data-testid="details-thumb"
          />
        </label>
      </div>
      <MetaMessages errors={errors} thumbnail={thumb} idPrefix="details" />
      <div className="wv-controls" style={{ justifyContent: 'flex-start' }}>
        <figure data-testid="thumb-current" style={{ margin: 0 }}>
          {item.thumbnailUrl ? (
            <img src={item.thumbnailUrl} alt="" width={96} height={72} />
          ) : null}
          <figcaption>
            {item.thumbnailUrl ? t('admin.thumbCurrent') : t('admin.thumbNone')}
          </figcaption>
        </figure>
        {showNew ? (
          <figure data-testid="thumb-new" style={{ margin: 0 }}>
            <img
              src={typed}
              alt=""
              width={96}
              height={72}
              onError={() => setFailedImage(typed)}
            />
            <figcaption>{t('admin.thumbNew')}</figcaption>
          </figure>
        ) : null}
      </div>
      {showNew && failedImage === typed ? (
        <p role="status" data-testid="thumb-broken">
          {t('admin.thumbBroken')}
        </p>
      ) : null}
      <button
        className="wv-btn wv-btn--small"
        type="submit"
        disabled={busy}
        data-testid="details-save"
      >
        {t('admin.saveDetails')}
      </button>
    </form>
  )
}
