import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../auth/AuthContext'
import RequireAuth from '../routes/RequireAuth'
import {
  TRANSITIONS,
  validateMedia,
  validateNewItem,
  validateTranslation,
  type AdminRepository,
  type FieldErrors,
  type MediaInput,
  type NewItemInput,
} from '../content/admin'
import { availableLanguages } from '../content/localize'
import {
  CONTENT_TYPES,
  type ContentItem,
  type ContentType,
  type PublishStatus,
  type Translation,
  type TranslationStatus,
} from '../content/types'
import { LANGUAGES } from '../i18n/languages'
import { useSeo } from '../lib/seo'
import { useData } from '../state/DataContext'
import { useAsync } from '../state/useAsync'
import { useUiLang } from '../state/useCatalogue'
import { AsyncBoundary } from '../ui/Status'
import {
  CategoryCountryFields,
  DetailsForm,
  MetaMessages,
} from './AdminDetails'
import { useAdminLists, type AdminLists } from '../state/useAdminLists'
import type { AsyncState } from '../state/useAsync'

const STATUSES: PublishStatus[] = ['draft', 'review', 'published', 'archived']
const MEDIA_KINDS: MediaInput['kind'][] = [
  'image',
  'audio',
  'video',
  'subtitle',
  'lyrics',
]
const T_STATUSES: TranslationStatus[] = ['draft', 'review', 'complete']

function messageOf(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

function Editor({
  item,
  admin,
  lists,
  onChanged,
}: {
  item: ContentItem
  admin: AdminRepository
  lists: AsyncState<AdminLists>
  onChanged: () => void
}) {
  const { t } = useTranslation()
  const [lang, setLang] = useState('en')
  const existing = item.translations.find((x) => x.language === lang)
  const formKey = `${item.id}:${lang}:${existing?.status ?? ''}:${existing?.title ?? ''}`
  const [stored, setStored] = useState<{
    key: string
    title: string
    description: string
    body: string
    status: TranslationStatus
  } | null>(null)
  const form =
    stored?.key === formKey
      ? stored
      : {
          key: formKey,
          title: existing?.title ?? '',
          description: existing?.description ?? '',
          body: existing?.body ? JSON.stringify(existing.body, null, 2) : '',
          status: existing?.status ?? ('draft' as TranslationStatus),
        }
  const patch = (p: Partial<typeof form>) => setStored({ ...form, ...p })
  const { title, description, body } = form
  const tStatus = form.status
  const [errors, setErrors] = useState<FieldErrors>({})
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [media, setMedia] = useState<MediaInput>({
    kind: 'image',
    language: null,
    url: '',
    mime: null,
    label: null,
  })

  async function run(fn: () => Promise<void>) {
    try {
      await fn()
      setMsg({ ok: true, text: t('admin.saved') })
      onChanged()
    } catch (e) {
      setMsg({ ok: false, text: messageOf(e) })
    }
  }

  async function saveTranslation(e: FormEvent) {
    e.preventDefault()
    const errs = validateTranslation({ title, description })
    let parsed: Translation['body'] = null
    if (body.trim()) {
      try {
        parsed = JSON.parse(body)
      } catch {
        errs.body = 'json'
      }
    }
    setErrors(errs)
    if (Object.keys(errs).length)
      return setMsg({ ok: false, text: t('admin.invalid') })
    await run(() =>
      admin.upsertTranslation(item.id, {
        language: lang,
        title: title.trim(),
        description,
        body: parsed,
        status: tStatus,
      }),
    )
  }

  async function addMedia(e: FormEvent) {
    e.preventDefault()
    const errs = validateMedia(media)
    setErrors(errs)
    if (Object.keys(errs).length)
      return setMsg({ ok: false, text: t('admin.invalid') })
    await run(async () => {
      await admin.addMedia(item.id, media)
      setMedia({ ...media, url: '' })
    })
  }

  const done = availableLanguages(item)
  const missing = LANGUAGES.map((l) => l.code).filter((c) => !done.includes(c))
  return (
    <section
      className="wv-panel"
      data-testid="admin-editor"
      aria-label={item.slug}
    >
      <h2>
        {item.slug}{' '}
        <span className="wv-chip" data-testid="item-status">
          {t(`admin.status.${item.status}`)}
        </span>
      </h2>
      <p className="wv-lead" data-testid="coverage">
        {missing.length
          ? t('admin.missing', { langs: missing.join(', ') })
          : t('admin.complete')}
      </p>
      <div className="wv-controls" style={{ justifyContent: 'flex-start' }}>
        {TRANSITIONS[item.status].map((s) => (
          <button
            key={s}
            className="wv-btn wv-btn--small"
            data-testid={`move-${s}`}
            onClick={() => void run(() => admin.setStatus(item.id, s))}
          >
            {t('admin.moveTo', { status: t(`admin.status.${s}`) })}
          </button>
        ))}
        <label className="wv-check">
          <input
            type="checkbox"
            checked={item.featured}
            onChange={(e) =>
              void run(() => admin.setFeatured(item.id, e.target.checked))
            }
          />{' '}
          {t('admin.featured')}
        </label>
      </div>
      {msg ? (
        <p
          role={msg.ok ? 'status' : 'alert'}
          className={msg.ok ? '' : 'wv-status--error'}
          data-testid="admin-msg"
        >
          {msg.text}
        </p>
      ) : null}

      <DetailsForm
        key={`${item.id}|${item.ageMin}|${item.ageMax}|${item.thumbnailUrl}|${item.categorySlug}|${item.countryCode}`}
        item={item}
        admin={admin}
        lists={lists}
        onSaved={onChanged}
        onMessage={setMsg}
      />

      <h3>{t('admin.translations')}</h3>
      <form
        onSubmit={(e) => void saveTranslation(e)}
        className="wv-detail"
        style={{ padding: 0 }}
      >
        <label className="wv-field">
          {t('admin.language')}
          <select
            className="wv-select"
            value={lang}
            onChange={(e) => {
              setLang(e.target.value)
              setErrors({})
            }}
            data-testid="tr-lang"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native}
                {done.includes(l.code) ? ' ✓' : ''}
              </option>
            ))}
          </select>
        </label>
        <label className="wv-field">
          {t('admin.title_')}
          <input
            className="wv-input"
            value={title}
            onChange={(e) => patch({ title: e.target.value })}
            aria-invalid={!!errors.title}
            data-testid="tr-title"
          />
        </label>
        <label className="wv-field">
          {t('admin.description')}
          <textarea
            className="wv-input"
            rows={2}
            value={description}
            onChange={(e) => patch({ description: e.target.value })}
            aria-invalid={!!errors.description}
          />
        </label>
        <label className="wv-field">
          {t('admin.body')}
          <textarea
            className="wv-input"
            rows={4}
            value={body}
            onChange={(e) => patch({ body: e.target.value })}
            aria-invalid={!!errors.body}
          />
        </label>
        <label className="wv-field">
          {t('admin.translationStatus')}
          <select
            className="wv-select"
            value={tStatus}
            onChange={(e) =>
              patch({ status: e.target.value as TranslationStatus })
            }
            data-testid="tr-status"
          >
            {T_STATUSES.map((s) => (
              <option key={s} value={s}>
                {t(`admin.tStatus.${s}`)}
              </option>
            ))}
          </select>
        </label>
        <button
          className="wv-btn wv-btn--small"
          type="submit"
          data-testid="tr-save"
        >
          {t('admin.saveTranslation')}
        </button>
      </form>

      <h3>{t('admin.media')}</h3>
      <ul>
        {item.media.map((m) => (
          <li key={m.id}>
            {m.kind} {m.language ?? ''} <code>{m.url}</code>{' '}
            <button
              className="wv-btn wv-btn--ghost wv-btn--small"
              onClick={() => void run(() => admin.removeMedia(m.id))}
            >
              {t('admin.remove')}
            </button>
          </li>
        ))}
      </ul>
      <form
        onSubmit={(e) => void addMedia(e)}
        className="wv-controls"
        style={{ justifyContent: 'flex-start' }}
      >
        <label className="wv-field">
          {t('admin.mediaKind')}
          <select
            className="wv-select"
            value={media.kind}
            onChange={(e) =>
              setMedia({ ...media, kind: e.target.value as MediaInput['kind'] })
            }
          >
            {MEDIA_KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label className="wv-field">
          {t('admin.mediaLanguage')}
          <select
            className="wv-select"
            value={media.language ?? ''}
            onChange={(e) =>
              setMedia({ ...media, language: e.target.value || null })
            }
          >
            <option value="">—</option>
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.native}
              </option>
            ))}
          </select>
        </label>
        <label className="wv-field">
          {t('admin.mediaUrl')}
          <input
            className="wv-input"
            value={media.url}
            onChange={(e) => setMedia({ ...media, url: e.target.value })}
            aria-invalid={!!errors.url}
            data-testid="media-url"
          />
        </label>
        <button className="wv-btn wv-btn--small" type="submit">
          {t('admin.addMedia')}
        </button>
      </form>
    </section>
  )
}

function Studio({ admin }: { admin: AdminRepository }) {
  const { t } = useTranslation()
  const ui = useUiLang()
  const [status, setStatus] = useState<PublishStatus | ''>('')
  const [type, setType] = useState<ContentType | ''>('')
  const [q, setQ] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const state = useAsync(
    () => admin.list({ status: status || null, type: type || null, q }),
    `admin|${status}|${type}|${q}`,
  )
  const [form, setForm] = useState<NewItemInput>({
    slug: '',
    contentType: 'story',
    originalLanguage: 'en',
    ageMin: 3,
    ageMax: 10,
    thumbnailUrl: '',
    categorySlug: null,
    countryCode: null,
  })
  const [errors, setErrors] = useState<FieldErrors>({})
  const [createError, setCreateError] = useState<string | null>(null)
  const lists = useAdminLists()
  const current = state.data?.find((i) => i.id === selected) ?? null

  async function create(e: FormEvent) {
    e.preventDefault()
    const errs = validateNewItem(form)
    setErrors(errs)
    setCreateError(null)
    if (Object.keys(errs).length) return
    try {
      const made = await admin.create(form)
      setSelected(made.id)
      setForm({ ...form, slug: '' })
      state.reload()
    } catch (err) {
      setCreateError(messageOf(err))
    }
  }

  useSeo({ title: t('admin.title'), path: '/admin', ui, noindex: true })
  return (
    <div className="wv-detail wv-admin" data-testid="admin">
      <h1 className="wv-h2" style={{ fontSize: 'var(--text-2xl)' }}>
        {t('admin.title')}
      </h1>
      <form
        className="wv-panel"
        onSubmit={(e) => void create(e)}
        aria-label={t('admin.new')}
        noValidate
      >
        <h2>{t('admin.new')}</h2>
        <div className="wv-controls" style={{ justifyContent: 'flex-start' }}>
          <label className="wv-field">
            {t('admin.slug')}
            <input
              className="wv-input"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              aria-invalid={!!errors.slug}
              data-testid="new-slug"
            />
          </label>
          <label className="wv-field">
            {t('admin.type')}
            <select
              className="wv-select"
              value={form.contentType}
              onChange={(e) => {
                const contentType = e.target.value as ContentType
                // A category belongs to one type: do not carry it over to another.
                const fits = lists.data?.categories.some(
                  (c) =>
                    c.slug === form.categorySlug &&
                    c.contentType === contentType,
                )
                setForm({
                  ...form,
                  contentType,
                  categorySlug: fits ? form.categorySlug : null,
                })
              }}
            >
              {CONTENT_TYPES.map((c) => (
                <option key={c} value={c}>
                  {t(`type.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="wv-field">
            {t('admin.language')}
            <select
              className="wv-select"
              value={form.originalLanguage}
              onChange={(e) =>
                setForm({ ...form, originalLanguage: e.target.value })
              }
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native}
                </option>
              ))}
            </select>
          </label>
          <label className="wv-field">
            {t('admin.ageMin')}
            <input
              className="wv-input"
              type="number"
              min={0}
              max={18}
              value={form.ageMin}
              onChange={(e) =>
                setForm({ ...form, ageMin: Number(e.target.value) })
              }
              aria-invalid={!!errors.age}
            />
          </label>
          <label className="wv-field">
            {t('admin.ageMax')}
            <input
              className="wv-input"
              type="number"
              min={0}
              max={18}
              value={form.ageMax}
              onChange={(e) =>
                setForm({ ...form, ageMax: Number(e.target.value) })
              }
              aria-invalid={!!errors.age}
            />
          </label>
          <label className="wv-field">
            {t('admin.thumbnail')}
            <input
              className="wv-input"
              value={form.thumbnailUrl}
              onChange={(e) =>
                setForm({ ...form, thumbnailUrl: e.target.value })
              }
              aria-invalid={!!errors.thumbnailUrl}
              data-testid="new-thumb"
            />
          </label>
          <CategoryCountryFields
            type={form.contentType}
            category={form.categorySlug ?? ''}
            country={form.countryCode ?? ''}
            onCategory={(slug) =>
              setForm({ ...form, categorySlug: slug || null })
            }
            onCountry={(code) =>
              setForm({ ...form, countryCode: code || null })
            }
            lists={lists}
            testIdPrefix="new"
          />
          <button
            className="wv-btn wv-btn--small"
            type="submit"
            data-testid="new-create"
          >
            {t('admin.create')}
          </button>
        </div>
        <MetaMessages
          errors={errors}
          thumbnail={form.thumbnailUrl}
          idPrefix="new"
        />
        {Object.keys(errors).length ? (
          <p role="alert" className="wv-status--error">
            {t('admin.invalid')}
          </p>
        ) : null}
        {createError ? (
          <p role="alert" className="wv-status--error">
            {createError}
          </p>
        ) : null}
      </form>

      <section className="wv-panel">
        <h2>{t('admin.list')}</h2>
        <div className="wv-controls" style={{ justifyContent: 'flex-start' }}>
          <label className="wv-field">
            {t('admin.filterStatus')}
            <select
              className="wv-select"
              value={status}
              onChange={(e) => setStatus(e.target.value as PublishStatus | '')}
              data-testid="admin-filter-status"
            >
              <option value="">{t('admin.all')}</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {t(`admin.status.${s}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="wv-field">
            {t('admin.type')}
            <select
              className="wv-select"
              value={type}
              onChange={(e) => setType(e.target.value as ContentType | '')}
            >
              <option value="">{t('admin.all')}</option>
              {CONTENT_TYPES.map((c) => (
                <option key={c} value={c}>
                  {t(`type.${c}`)}
                </option>
              ))}
            </select>
          </label>
          <label className="wv-field">
            {t('admin.search')}
            <input
              className="wv-input"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </label>
        </div>
        <AsyncBoundary state={state}>
          {(items) => (
            <ul
              data-testid="admin-list"
              style={{ listStyle: 'none', padding: 0 }}
            >
              {items.map((i) => (
                <li key={i.id} style={{ paddingBlock: '0.3rem' }}>
                  <button
                    className="wv-btn wv-btn--ghost wv-btn--small"
                    aria-pressed={selected === i.id}
                    onClick={() => setSelected(i.id)}
                    data-testid="admin-row"
                    data-slug={i.slug}
                  >
                    {i.slug} · {t(`admin.status.${i.status}`)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </AsyncBoundary>
      </section>
      {current ? (
        <Editor
          item={current}
          admin={admin}
          lists={lists}
          onChanged={state.reload}
        />
      ) : null}
    </div>
  )
}

function StaffGate({
  children,
}: {
  children: (admin: AdminRepository) => React.ReactNode
}) {
  const { t } = useTranslation()
  const { source, admin } = useData()
  const { client, user } = useAuth()
  const roles = useAsync(async () => {
    if (source === 'local') return true
    if (!client || !user) return false
    const { data, error } = await client
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id)
    if (error) throw new Error(error.message)
    return (data ?? []).length > 0
  }, `roles|${source}|${user?.id}`)
  if (!admin)
    return (
      <p className="wv-status wv-status--error" role="alert">
        {t('common.error')}
      </p>
    )
  return (
    <AsyncBoundary
      state={roles}
      isEmpty={(ok) => !ok}
      empty={<span role="alert">{t('admin.noAccess')}</span>}
    >
      {() => <>{children(admin)}</>}
    </AsyncBoundary>
  )
}

export default function Admin() {
  const { source } = useData()
  const body = <StaffGate>{(admin) => <Studio admin={admin} />}</StaffGate>
  // Local data source has a built-in dev staff identity; Supabase requires a real sign-in.
  return source === 'local' ? body : <RequireAuth>{body}</RequireAuth>
}
