import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import i18n, { loadLanguage } from '../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import ar from '../i18n/locales/ar/common.json'
import en from '../i18n/locales/en/common.json'
import es from '../i18n/locales/es/common.json'
import fr from '../i18n/locales/fr/common.json'
import ta from '../i18n/locales/ta/common.json'
import { authMessage } from '../lib/authMessage'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'

// ACC-4 (a language is "saved" only once the account row confirms it) and ACC-6 (no raw database text).
const PARENT = { id: 'parent-1', email: 'parent@example.com' }
const RAW = 'new row violates row-level security policy for table "children"'

async function openArea(
  fake: FakeClient = fakeClient({ sessionUser: PARENT }),
) {
  render(
    <MemoryRouter initialEntries={['/parent']}>
      <AuthProvider client={asClient(fake)}>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
  await screen.findByTestId('parent-area')
  await waitFor(() =>
    expect(screen.queryByTestId('profiles-loading')).not.toBeInTheDocument(),
  )
  return fake
}

const select = () => screen.getByTestId('language-select') as HTMLSelectElement
const choose = (code: string) =>
  fireEvent.change(select(), { target: { value: code } })
const saved = (language: string) => ({
  data: [{ id: PARENT.id, language }],
  error: null,
})
/** Server answers that the test releases when it wants to. */
function heldAnswers(fake: FakeClient) {
  const waiting: Array<(value: unknown) => void> = []
  fake.__answerParents(
    () => new Promise((resolve) => waiting.push(resolve as never)),
  )
  return async (index: number, value: unknown) => {
    await waitFor(() => expect(waiting.length).toBeGreaterThan(index))
    await act(async () => waiting[index]!(value))
  }
}

afterEach(async () => {
  await loadLanguage('en')
})

describe('saving the interface language', () => {
  it('applies the choice at once but reports success only after the server confirms', async () => {
    const fake = await openArea()
    const answer = heldAnswers(fake)
    choose('fr')
    await waitFor(() => expect(i18n.language).toBe('fr'))
    expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
    await answer(0, saved('fr'))
    expect(await screen.findByTestId('language-saved')).toHaveTextContent(
      fr.parentArea.languageSaved,
    )
    expect(screen.queryByTestId('language-error')).not.toBeInTheDocument()
  })

  it.each([
    ['no account row matched', { data: [], error: null }],
    [
      'the database refused',
      { data: null, error: { code: '42501', message: RAW } },
    ],
  ])(
    'shows a failure and restores the language when %s',
    async (_n, result) => {
      const fake = await openArea()
      fake.__answerParents(async () => result)
      choose('fr')
      expect(await screen.findByTestId('language-error')).toHaveTextContent(
        en.parentArea.languageNotSaved,
      )
      await waitFor(() => expect(i18n.language).toBe('en'))
      expect(select().value).toBe('en')
      expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
      expect(document.body.textContent).not.toContain('row-level security')
    },
  )

  it('can be retried, and then restores to the last confirmed language', async () => {
    const fake = await openArea()
    fake.__answerParents(async () => saved('ta'))
    choose('ta')
    await screen.findByTestId('language-saved')
    fake.__answerParents(async () => ({ data: [], error: null }))
    choose('ar')
    expect(await screen.findByTestId('language-error')).toHaveTextContent(
      ta.parentArea.languageNotSaved,
    )
    await waitFor(() => expect(i18n.language).toBe('ta'))
    expect(select().value).toBe('ta')
    fake.__answerParents(async () => saved('ar'))
    choose('ar')
    expect(await screen.findByTestId('language-saved')).toHaveTextContent(
      ar.parentArea.languageSaved,
    )
    expect(screen.queryByTestId('language-error')).not.toBeInTheDocument()
  })

  it('shows the language in use, even when it finishes loading after the screen', async () => {
    await openArea()
    expect(select().value).toBe('en')
    await act(() => loadLanguage('ta'))
    expect(select().value).toBe('ta')
  })

  it('lets only the latest choice decide what is shown', async () => {
    const fake = await openArea()
    const answer = heldAnswers(fake)
    choose('fr')
    await waitFor(() => expect(i18n.language).toBe('fr'))
    choose('es')
    await waitFor(() => expect(i18n.language).toBe('es'))
    await answer(0, saved('fr')) // older answer: recorded, not announced
    expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
    await answer(1, { data: [], error: null })
    expect(await screen.findByTestId('language-error')).toBeInTheDocument()
    await waitFor(() => expect(i18n.language).toBe('fr'))
    expect(select().value).toBe('fr')
    expect(es.parentArea.languageSaved).toBeTruthy()
  })
})

describe('grown-up area errors never show database text', () => {
  const failing = async (language = 'en') => {
    const fake = await openArea(
      fakeClient({
        sessionUser: PARENT,
        children: [
          {
            id: 'c1',
            parent_id: PARENT.id,
            nickname: 'Mila',
            age_range: '4-6',
            created_at: '2026-10-07T00:00:00.000Z',
          },
        ],
      }),
    )
    await screen.findByTestId('profile-item')
    await act(() => loadLanguage(language))
    fake.__failChildren({ code: '42501', message: RAW })
    return fake
  }

  it('when a profile cannot be added', async () => {
    await failing('ta')
    fireEvent.change(screen.getByTestId('nickname-input'), {
      target: { value: 'Tara' },
    })
    fireEvent.click(screen.getByTestId('create-profile'))
    expect(await screen.findByTestId('profile-error')).toHaveTextContent(
      ta.parentArea.createError,
    )
    expect(document.body.textContent).not.toContain('row-level security')
  })

  it('when a profile cannot be removed', async () => {
    await failing('ta')
    fireEvent.click(screen.getByTestId('delete-profile'))
    fireEvent.click(screen.getByTestId('confirm-delete'))
    expect(await screen.findByTestId('delete-error')).toHaveTextContent(
      ta.auth.genericError,
    )
    expect(document.body.textContent).not.toContain('row-level security')
  })

  it('when the account cannot be deleted', async () => {
    const fake = await failing('ta')
    fake.functions.invoke.mockResolvedValue({ error: { message: RAW } })
    fireEvent.change(screen.getByTestId('delete-account-input'), {
      target: { value: 'DELETE' },
    })
    fireEvent.click(screen.getByTestId('delete-account'))
    expect(await screen.findByTestId('account-error')).toHaveTextContent(
      ta.account.error,
    )
    expect(document.body.textContent).not.toContain('row-level security')
  })

  it('when an outcome has no code', () => {
    expect(authMessage(i18n.t, { ok: false, message: RAW })).toBe(
      en.auth.genericError,
    )
  })
})
