import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom'
import {
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest'
import '../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import ar from '../i18n/locales/ar/common.json'
import en from '../i18n/locales/en/common.json'
import es from '../i18n/locales/es/common.json'
import fr from '../i18n/locales/fr/common.json'
import hi from '../i18n/locales/hi/common.json'
import ja from '../i18n/locales/ja/common.json'
import ml from '../i18n/locales/ml/common.json'
import ta from '../i18n/locales/ta/common.json'
import zh from '../i18n/locales/zh/common.json'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { holdBundles, readRealBundles, resetLanguage } from '../test/bundles'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'
import { dataValue, item } from '../test/fakeRepo'

// ACC-10: the saved interface language is restored, without a default ever standing in for a choice.
const strings = { ar, en, es, fr, hi, ja, ml, ta, zh } as const
type Code = keyof typeof strings
const PARENT = { id: 'parent-1', email: 'parent@example.com' }
const OTHER = { id: 'parent-2', email: 'other@example.com' }
const COPY = 'wonderiva.uiLang'
const chosen = (language: string) => ({
  language,
  language_selected_at: '2026-11-27T10:00:00Z',
})
const unmarked = (language: string) => ({
  language,
  language_selected_at: null,
})

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="location">{location.pathname}</span>
      <button onClick={() => navigate('/ml/parents')}>probe-ml</button>
      <button onClick={() => navigate('/parent')}>probe-account</button>
    </>
  )
}

function mount(fake: FakeClient, path = '/parent') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={asClient(fake)}>
        <AppStateProvider>
          <DataProvider
            value={dataValue([item({ slug: 'one', featured: true })])}
          >
            <App />
            <Probe />
          </DataProvider>
        </AppStateProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
}

type Account = { language: string; language_selected_at: string | null }
const parent = (account: Account) =>
  fakeClient({ sessionUser: PARENT, account })

const browser = (language: string) =>
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue([language])
const select = () => screen.getByTestId('language-select') as HTMLSelectElement
const choose = (code: string) =>
  fireEvent.change(select(), { target: { value: code } })
const writes = (fake: FakeClient) => fake.__calls.updates.map((u) => u.language)
const path = () => screen.getByTestId('location').textContent
const lang = () => document.documentElement.lang
const readNotice = () => screen.queryByTestId('language-read-error')
const flush = () => act(() => new Promise<void>((done) => setTimeout(done, 0)))
/** The account area is on screen and the account row has been dealt with. */
async function area(fake: FakeClient) {
  await screen.findByTestId('language-select')
  await waitFor(() => expect(fake.__calls.reads.length).toBeGreaterThan(0))
  await flush()
}
async function shows(code: Code) {
  await waitFor(() => expect(lang()).toBe(code))
  expect(document.documentElement.dir).toBe(code === 'ar' ? 'rtl' : 'ltr')
  const title = screen.queryByTestId('parent-area')
  if (title) {
    expect(title).toHaveTextContent(strings[code].parentArea.title)
    expect(select().value).toBe(code)
  }
}
/** Account reads that the test answers when it wants to. */
function heldReads(fake: FakeClient) {
  const waiting: Array<(value: unknown) => void> = []
  fake.__answerParentsRead(
    () => new Promise((resolve) => waiting.push(resolve as never)),
  )
  return async (index: number, value: unknown) => {
    await waitFor(() => expect(waiting.length).toBeGreaterThan(index))
    await act(async () => {
      waiting[index]!(value)
      await new Promise((done) => setTimeout(done, 0))
    })
  }
}
const row = (account: Account, id = PARENT.id) => ({
  data: [{ id, ...account }],
  error: null,
})

beforeAll(readRealBundles)
beforeEach(async () => {
  await resetLanguage()
  browser('en-US')
})
afterEach(() => vi.restoreAllMocks())

describe('restoring the saved language (B-1, B-2, B-3, B-4, B-5, B-17)', () => {
  it.each(['ta', 'ml', 'hi', 'ar', 'es', 'fr', 'ja', 'zh'] as const)(
    'shows a saved %s choice and writes nothing',
    async (code) => {
      const fake = parent(chosen(code))
      mount(fake)
      await area(fake)
      await shows(code)
      expect(writes(fake)).toEqual([])
    },
  )

  it('restores it after a reload, and on a second device with nothing stored', async () => {
    const fake = parent(chosen('ta'))
    const first = mount(fake)
    await area(fake)
    await shows('ta')
    first.unmount()
    await resetLanguage() // a device that has never seen this account
    mount(fake)
    await shows('ta')
  })

  it('restores chosen English over another browser language', async () => {
    browser('ta-IN')
    const fake = parent(chosen('en'))
    mount(fake)
    await area(fake)
    await shows('en')
  })

  it('applies a non-English value saved before choices were recorded', async () => {
    const fake = parent(unmarked('fr'))
    mount(fake)
    await area(fake)
    await shows('fr')
    expect(writes(fake)).toEqual([])
  })

  it('treats unrecorded English as unknown: browser language, nothing written', async () => {
    browser('ta-IN')
    const fake = parent(unmarked('en'))
    mount(fake)
    await area(fake)
    await shows('ta')
    expect(writes(fake)).toEqual([])
    expect(fake.__account).toEqual(unmarked('en'))
    expect(readNotice()).not.toBeInTheDocument()
  })

  it.each(['de', 'zh-Hant', 'xx'])(
    'ignores the unsupported saved value %s',
    async (value) => {
      browser('ta-IN')
      const fake = parent(chosen(value))
      mount(fake)
      await area(fake)
      await shows('ta')
      expect(readNotice()).not.toBeInTheDocument()
    },
  )
})

describe('who is asked, and how often (B-6, B-13)', () => {
  it('asks nothing for a visitor who is signed out', async () => {
    browser('ta-IN')
    const fake = fakeClient({ sessionUser: null })
    mount(fake)
    await screen.findByTestId('sign-in')
    await waitFor(() => expect(lang()).toBe('ta'))
    expect(fake.__calls.reads).toEqual([])
  })

  it('reads once per sign-in, not again on a token refresh', async () => {
    const fake = parent(chosen('ta'))
    mount(fake)
    await area(fake)
    await act(async () => fake.__emit('TOKEN_REFRESHED', { user: PARENT }))
    await act(async () => fake.__emit('USER_UPDATED', { user: PARENT }))
    await flush()
    expect(fake.__calls.reads).toEqual([PARENT.id])
    await act(async () => fake.__emit('SIGNED_OUT', null))
    await act(async () => fake.__emit('SIGNED_IN', { user: PARENT }))
    await waitFor(() =>
      expect(fake.__calls.reads).toEqual([PARENT.id, PARENT.id]),
    )
  })
})

describe('while the saved language is being read (B-7)', () => {
  it('does not block the screen, and a choice made meanwhile wins', async () => {
    const fake = parent(chosen('ta'))
    const answer = heldReads(fake)
    mount(fake)
    await screen.findByTestId('language-select')
    expect(select()).toBeEnabled()
    choose('ml')
    await screen.findByTestId('language-saved')
    await answer(0, row(chosen('ta'))) // late and out of date
    await shows('ml')
    expect(writes(fake)).toEqual(['ml'])
    expect(window.localStorage.getItem(COPY)).toBe('"ml"')
  })

  it('discards the late result even when the choice failed to load', async () => {
    const bundles = holdBundles()
    const fake = parent(chosen('ta'))
    const answer = heldReads(fake)
    mount(fake)
    await screen.findByTestId('language-select')
    choose('ml')
    await bundles.fail('ml')
    await answer(0, row(chosen('ta')))
    expect(lang()).toBe('en')
    expect(screen.getByTestId('language-load-error')).toBeInTheDocument()
    expect(bundles.pending()).toEqual([])
    await bundles.drain()
  })

  it('a failed save after a late read restores what the account holds', async () => {
    const fake = parent(chosen('ta'))
    const answer = heldReads(fake)
    fake.__answerParents(async () => ({ data: [], error: null }))
    mount(fake)
    await screen.findByTestId('language-select')
    choose('fr')
    await screen.findByTestId('language-error')
    await answer(0, row(chosen('ta')))
    await shows('ta')
  })
})

describe('when the saved language cannot be read (B-8, D7)', () => {
  const failures: Array<[string, () => Promise<unknown>]> = [
    [
      'the database refuses',
      async () => ({
        data: null,
        error: { message: 'permission denied for table parents' },
      }),
    ],
    ['there is no account row', async () => ({ data: [], error: null })],
    [
      'the request throws',
      async () => {
        throw new TypeError('Failed to fetch')
      },
    ],
    [
      'another account’s row comes back',
      async () => row(chosen('ta'), OTHER.id),
    ],
  ]

  it.each(failures)(
    'says so and changes nothing when %s',
    async (_n, answer) => {
      browser('ml-IN')
      const fake = parent(chosen('ta'))
      fake.__answerParentsRead(answer)
      mount(fake)
      await area(fake)
      await waitFor(() => expect(readNotice()).toBeInTheDocument())
      await shows('ml')
      expect(readNotice()).toHaveTextContent(ml.parentArea.languageNotLoaded)
      expect(document.body.textContent).not.toContain('permission denied')
      expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
      expect(writes(fake)).toEqual([])
    },
  )

  it('applies the saved language when Retry succeeds', async () => {
    const fake = parent(chosen('ta'))
    fake.__answerParentsRead(async () => ({ data: [], error: null }))
    mount(fake)
    await area(fake)
    await screen.findByTestId('language-read-error')
    fake.__answerParentsRead(null)
    fireEvent.click(screen.getByTestId('language-read-retry'))
    await shows('ta')
    expect(readNotice()).not.toBeInTheDocument()
  })

  it('falls back to the device copy, still saying that it could not load', async () => {
    window.localStorage.setItem(COPY, '"fr"')
    const fake = parent(chosen('ta'))
    fake.__answerParentsRead(async () => ({ data: [], error: null }))
    mount(fake)
    await area(fake)
    await shows('fr')
    expect(readNotice()).toHaveTextContent(fr.parentArea.languageNotLoaded)
    expect(window.localStorage.getItem(COPY)).toBe('"fr"')
  })

  it('stops saying so once a choice has been saved', async () => {
    const fake = parent(chosen('ta'))
    fake.__answerParentsRead(async () => ({ data: [], error: null }))
    mount(fake)
    await area(fake)
    await screen.findByTestId('language-read-error')
    choose('es')
    await screen.findByTestId('language-saved')
    expect(readNotice()).not.toBeInTheDocument()
  })
})

describe('saving after restoring (B-9)', () => {
  it('puts the saved language back when a save fails, without claiming success', async () => {
    const fake = parent(chosen('ta'))
    mount(fake)
    await area(fake)
    await shows('ta')
    fake.__answerParents(async () => ({ data: [], error: null }))
    choose('fr')
    await screen.findByTestId('language-error')
    await shows('ta')
    expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
    expect(window.localStorage.getItem(COPY)).toBe('"ta"')
  })
})

describe('leaving the grown-up area while a choice is unsettled (A-7, B-12)', () => {
  it('a save that fails on the child page just opened leaves that page as its address says', async () => {
    const fake = parent(chosen('ta'))
    mount(fake)
    await area(fake)
    await shows('ta')
    let refuse: (value: unknown) => void = () => undefined
    fake.__answerParents(
      () => new Promise((resolve) => (refuse = resolve as never)),
    )
    choose('fr')
    await waitFor(() => expect(writes(fake)).toEqual(['fr']))
    fireEvent.click(screen.getByRole('link', { name: fr.nav.backToChild }))
    await waitFor(() => expect(path()).toBe('/fr'))
    await act(async () => {
      refuse({ data: [], error: null })
      await new Promise((done) => setTimeout(done, 0))
    })
    expect(path()).toBe('/fr')
    await shows('fr')
    // the account still holds Tamil, and the start page says so
    fireEvent.click(screen.getByText('probe-account'))
    await area(fake)
    await shows('ta')
  })

  it('a choice that fails after the area was left does not displace the saved language later', async () => {
    const bundles = holdBundles()
    const fake = parent(chosen('en'))
    const answer = heldReads(fake)
    mount(fake)
    await screen.findByTestId('language-select')
    choose('ml')
    fireEvent.click(screen.getByText('probe-ml'))
    await bundles.fail('ml')
    await answer(0, row(chosen('es')))
    fireEvent.click(screen.getByText('probe-account'))
    await bundles.arrive('es')
    await shows('es')
    await bundles.drain()
  })
})

describe('the device copy and changes of user (B-11, D6)', () => {
  it('holds the language code and nothing else', async () => {
    const fake = parent(chosen('ta'))
    mount(fake)
    await area(fake)
    await waitFor(() => expect(window.localStorage.getItem(COPY)).toBe('"ta"'))
    const stored = Object.entries({ ...window.localStorage })
    expect(JSON.stringify(stored)).not.toContain(PARENT.id)
    expect(JSON.stringify(stored)).not.toContain(PARENT.email)
  })

  it('is removed at sign-out, and the screen keeps its language', async () => {
    const fake = parent(chosen('ta'))
    mount(fake)
    await area(fake)
    await shows('ta')
    fireEvent.click(screen.getByTestId('sign-out'))
    await screen.findByTestId('sign-in')
    await flush()
    expect(window.localStorage.getItem(COPY)).toBeNull()
    expect(lang()).toBe('ta')
  })

  it('is removed for a visitor who arrives signed out, and not applied', async () => {
    window.localStorage.setItem(COPY, '"ta"')
    const fake = fakeClient({ sessionUser: null })
    mount(fake)
    await screen.findByTestId('sign-in')
    await flush()
    expect(window.localStorage.getItem(COPY)).toBeNull()
    await waitFor(() => expect(lang()).toBe('en'))
  })

  it('is removed when the account has no chosen language', async () => {
    window.localStorage.setItem(COPY, '"ta"')
    const fake = parent(unmarked('en'))
    mount(fake)
    await area(fake)
    await shows('en')
    expect(window.localStorage.getItem(COPY)).toBeNull()
  })

  it.each(['"de"', '42', 'not json', '{"language":"ta"}'])(
    'is ignored when it holds %s',
    async (stored) => {
      window.localStorage.setItem(COPY, stored)
      const fake = parent(chosen('ta'))
      const answer = heldReads(fake)
      mount(fake)
      await screen.findByTestId('language-select')
      await shows('en')
      await answer(0, row(chosen('ta')))
      await shows('ta')
    },
  )

  it('gives the next account its own language and drops the earlier read', async () => {
    const fake = parent(chosen('ta'))
    const answer = heldReads(fake)
    mount(fake)
    await screen.findByTestId('language-select')
    await act(async () => {
      fake.__setSession(null)
      fake.__emit('SIGNED_OUT', null)
    })
    await act(async () => {
      fake.__setSession({ user: OTHER })
      fake.__emit('SIGNED_IN', { user: OTHER })
    })
    await answer(1, row(chosen('es'), OTHER.id))
    await shows('es')
    await answer(0, row(chosen('ta')))
    await shows('es')
    expect(window.localStorage.getItem(COPY)).toBe('"es"')
  })
})

describe('the address and the start page (B-12, D3)', () => {
  it('never overrides a language in the address', async () => {
    const fake = parent(chosen('ta'))
    mount(fake, '/fr/parents')
    await waitFor(() => expect(fake.__calls.reads.length).toBe(1))
    await flush()
    await shows('fr')
    expect(path()).toBe('/fr/parents')
  })

  it('opens / in the saved language', async () => {
    const fake = parent(chosen('ta'))
    mount(fake, '/')
    await waitFor(() => expect(path()).toBe('/ta'))
    await shows('ta')
  })

  it('opens / with the device copy while reading, then the saved language', async () => {
    window.localStorage.setItem(COPY, '"fr"')
    const fake = parent(chosen('ta'))
    const answer = heldReads(fake)
    mount(fake, '/')
    await waitFor(() => expect(path()).toBe('/fr'))
    await shows('fr')
    await answer(0, row(chosen('ta')))
    await waitFor(() => expect(path()).toBe('/ta'))
    await shows('ta')
  })

  it('stays on the fallback when the read fails', async () => {
    browser('ml-IN')
    const fake = parent(chosen('ta'))
    fake.__answerParentsRead(async () => ({ data: [], error: null }))
    mount(fake, '/')
    await waitFor(() => expect(fake.__calls.reads.length).toBe(1))
    await flush()
    expect(path()).toBe('/ml')
  })

  it('does not move a reader who has gone elsewhere before the answer', async () => {
    const fake = parent(chosen('ta'))
    const answer = heldReads(fake)
    mount(fake, '/')
    await waitFor(() => expect(path()).toBe('/en'))
    fireEvent.click(screen.getByText('probe-ml'))
    await shows('ml')
    await answer(0, row(chosen('ta')))
    expect(path()).toBe('/ml/parents')
    await shows('ml')
  })

  it('returns to the child area in the language just saved', async () => {
    const fake = parent(chosen('ta'))
    mount(fake)
    await area(fake)
    choose('fr')
    await screen.findByTestId('language-saved')
    fireEvent.click(screen.getByRole('link', { name: fr.nav.backToChild }))
    await waitFor(() => expect(path()).toBe('/fr'))
    await shows('fr')
  })

  it('keeps browser detection for an address without a supported language', async () => {
    browser('ml-IN')
    const fake = parent(chosen('ta'))
    mount(fake, '/stories')
    await waitFor(() => expect(path()).toBe('/ml/stories'))
    await flush()
    expect(path()).toBe('/ml/stories')
  })

  it('opens / by browser language for a signed-out visitor, whatever was stored', async () => {
    window.localStorage.setItem(COPY, '"ta"')
    browser('ml-IN')
    mount(fakeClient({ sessionUser: null }), '/')
    await waitFor(() => expect(path()).toBe('/ml'))
    await flush()
    expect(path()).toBe('/ml')
    expect(window.localStorage.getItem(COPY)).toBeNull()
  })
})

describe('other axes and the recovery page (B-14, B-16)', () => {
  it('leaves the content language preference alone', async () => {
    const prefs = JSON.stringify({ contentLang: 'ml', maxAge: null })
    window.localStorage.setItem('wonderiva.prefs', prefs)
    const fake = parent(chosen('ta'))
    mount(fake)
    await area(fake)
    await shows('ta')
    expect(window.localStorage.getItem('wonderiva.prefs')).toBe(prefs)
  })

  it('shows the password recovery form in the saved language', async () => {
    const fake = parent(chosen('ta'))
    mount(fake, '/parent/reset')
    await waitFor(() => expect(fake.__calls.reads.length).toBe(1))
    await act(async () => fake.__emit('PASSWORD_RECOVERY', { user: PARENT }))
    await shows('ta')
    expect(screen.getByTestId('reset-password')).toHaveTextContent(
      ta.auth.resetTitle,
    )
    expect(screen.getByTestId('new-password-input')).toBeInTheDocument()
    expect(fake.__calls.reads).toEqual([PARENT.id])
  })
})
