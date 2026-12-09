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
import en from '../i18n/locales/en/common.json'
import es from '../i18n/locales/es/common.json'
import hi from '../i18n/locales/hi/common.json'
import ml from '../i18n/locales/ml/common.json'
import ta from '../i18n/locales/ta/common.json'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { holdBundles, readRealBundles, resetLanguage } from '../test/bundles'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'
import { dataValue, item } from '../test/fakeRepo'

// I18N-9 A-4, A-8 and ACC-10 (D1, D2): saves and downloads that overlap, in any order. What the account
// holds, what the screen shows and what is still on its way are three different things.
const PARENT = { id: 'parent-1', email: 'parent@example.com' }
const OTHER = { id: 'parent-2', email: 'other@example.com' }
const strings = { en, es, hi, ml, ta } as const
type Code = keyof typeof strings
let bundles: ReturnType<typeof holdBundles>

const chosen = (language: string) => ({
  language,
  language_selected_at: '2026-11-27T10:00:00Z',
})
const unmarked = { language: 'en', language_selected_at: null }

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="location">{location.pathname}</span>
      <button onClick={() => navigate('/ta/parents')}>probe-child</button>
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

const flush = () => act(() => new Promise<void>((done) => setTimeout(done, 0)))
const byId = (id: string) => screen.queryByTestId(id)
const select = () => screen.getByTestId('language-select') as HTMLSelectElement
const choose = (code: string) =>
  fireEvent.change(select(), { target: { value: code } })
const writes = (fake: FakeClient) => fake.__calls.updates.map((u) => u.language)
const lang = () => document.documentElement.lang
const notice = () => byId('language-load-error')
const copy = () => window.localStorage.getItem('wonderiva.uiLang')
const saved = (language: string, id = PARENT.id) => ({
  data: [{ id, language }],
  error: null,
})
const refused = { data: [], error: null }
const row = (account: object, id = PARENT.id) => ({
  data: [{ id, ...account }],
  error: null,
})

/** The account area of a grown-up whose saved language is Spanish, fully shown. */
async function openSpanish() {
  const fake = fakeClient({ sessionUser: PARENT, account: chosen('es') })
  mount(fake)
  await screen.findByTestId('language-select')
  await bundles.arrive('es')
  await flush()
  return fake
}

function held(register: (answer: () => Promise<unknown>) => void) {
  const waiting: Array<(value: unknown) => void> = []
  register(() => new Promise((resolve) => waiting.push(resolve as never)))
  return async (index: number, value: unknown) => {
    await waitFor(() => expect(waiting.length).toBeGreaterThan(index))
    await act(async () => {
      waiting[index]!(value)
      await new Promise((done) => setTimeout(done, 0))
    })
  }
}
const heldSaves = (fake: FakeClient) => held(fake.__answerParents)
const heldReads = (fake: FakeClient) => held(fake.__answerParentsRead)

/** The whole account screen is in one language, and its selector says the same. */
function expectScreen(code: Code) {
  expect(lang()).toBe(code)
  expect(screen.getByTestId('parent-area')).toHaveTextContent(
    strings[code].parentArea.title,
  )
  expect(select().value).toBe(code)
}
function expectNotice(failed: string, wordedIn: Code) {
  expect(notice()).toHaveTextContent(
    strings[wordedIn].common.languageFailed.replace('{{language}}', failed),
  )
}

beforeAll(readRealBundles)
beforeEach(async () => {
  await resetLanguage()
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US'])
  bundles = holdBundles()
})
afterEach(async () => {
  await bundles.drain()
  vi.restoreAllMocks()
})

describe('a failed save and a failed download together (H-1, M-1)', () => {
  it.each(['save first', 'download first'])(
    'ends on the saved language with both outcomes said, %s',
    async (order) => {
      const fake = await openSpanish()
      const answer = heldSaves(fake)
      choose('ta')
      await bundles.arrive('ta')
      choose('hi')
      if (order === 'save first') {
        await answer(0, refused)
        await bundles.fail('hi')
      } else {
        await bundles.fail('hi')
        await answer(0, refused)
      }
      expectScreen('es')
      expectNotice('हिन्दी', 'es')
      expect(byId('language-error')).toHaveTextContent(
        es.parentArea.languageNotSaved,
      )
      expect(byId('language-saved')).not.toBeInTheDocument()
      expect(writes(fake)).toEqual(['ta'])
      expect(copy()).toBe('"es"')
    },
  )

  it('puts the saved language back at once, while the newer choice is still on its way', async () => {
    const fake = await openSpanish()
    const answer = heldSaves(fake)
    choose('ta')
    await bundles.arrive('ta')
    choose('hi')
    await answer(0, refused)
    expect(lang()).toBe('es')
    expect(select().value).toBe('hi')
    expect(select()).toHaveAttribute('aria-busy', 'true')
    expect(byId('language-error')).toBeInTheDocument()
    await bundles.arrive('hi')
    expect(lang()).toBe('hi')
    await answer(1, saved('hi'))
    expect(byId('language-saved')).toBeInTheDocument()
    expect(byId('language-error')).not.toBeInTheDocument()
  })

  // H-1, first sequence of the pre-push review.
  it('a third choice that fails ends on the saved language with its own notice', async () => {
    const fake = await openSpanish()
    const answer = heldSaves(fake)
    choose('ta')
    await bundles.arrive('ta')
    choose('hi')
    await answer(0, refused)
    choose('ml')
    await bundles.fail('ml')
    await bundles.fail('hi')
    expectScreen('es')
    expectNotice('മലയാളം', 'es')
    expect(byId('language-saved')).not.toBeInTheDocument()
    expect(writes(fake)).toEqual(['ta'])
  })

  // H-1, second sequence.
  it('a failed choice on a later visit still reports itself', async () => {
    const fake = await openSpanish()
    const answer = heldSaves(fake)
    choose('ta')
    await bundles.arrive('ta')
    choose('hi')
    await answer(0, refused)
    fireEvent.click(screen.getByText('probe-child'))
    await bundles.arrive('hi')
    fireEvent.click(screen.getByText('probe-account'))
    await screen.findByTestId('language-select')
    await flush()
    expectScreen('es')
    choose('ml')
    await bundles.fail('ml')
    expectScreen('es')
    expectNotice('മലയാളം', 'es')
  })

  it('Try again then shows and saves the failed choice without a reload', async () => {
    const fake = await openSpanish()
    const answer = heldSaves(fake)
    choose('ta')
    await bundles.arrive('ta')
    choose('hi')
    await answer(0, refused)
    await bundles.fail('hi')
    fireEvent.click(screen.getByTestId('language-retry'))
    await bundles.arrive('hi')
    await answer(1, saved('hi'))
    expectScreen('hi')
    expect(notice()).not.toBeInTheDocument()
    expect(byId('language-saved')).toBeInTheDocument()
    expect(writes(fake)).toEqual(['ta', 'hi'])
  })

  it('a save confirmed after a newer download failed keeps that notice', async () => {
    const fake = await openSpanish()
    const answer = heldSaves(fake)
    choose('ta')
    await bundles.arrive('ta')
    choose('ml')
    await bundles.fail('ml')
    await answer(0, saved('ta'))
    expectScreen('ta')
    expectNotice('മലയാളം', 'ta')
    expect(byId('language-saving')).not.toBeInTheDocument()
    expect(copy()).toBe('"ta"')
  })

  it('a late account answer does not erase a newer failure notice', async () => {
    const fake = fakeClient({ sessionUser: PARENT, account: chosen('es') })
    const read = heldReads(fake)
    const answer = heldSaves(fake)
    mount(fake)
    await screen.findByTestId('language-select')
    choose('ta')
    await bundles.arrive('ta')
    choose('ml')
    await answer(0, refused)
    await bundles.fail('ml')
    expectScreen('en') // nothing is known to be saved yet
    await read(0, row(chosen('es')))
    await bundles.arrive('es')
    expectScreen('es')
    expectNotice('മലയാളം', 'es')
  })
})

describe('when the saved language itself cannot be downloaded', () => {
  /** The account's answer arrives while a choice is shown, so Spanish was never downloaded. */
  async function refusedBeforeSpanishLoaded() {
    const fake = fakeClient({ sessionUser: PARENT, account: chosen('es') })
    const read = heldReads(fake)
    const answer = heldSaves(fake)
    mount(fake)
    await screen.findByTestId('language-select')
    choose('ta')
    await bundles.arrive('ta')
    await read(0, row(chosen('es')))
    return { fake, answer }
  }

  // A-8, PD-6 (milestone §13.2, rules 2 and 4): the refused language stays on screen while the saved one cannot
  // be downloaded. It is not presented as saved.
  it('leaves the refused language on screen, never as saved, while the saved one is on its way and after it fails', async () => {
    const { fake, answer } = await refusedBeforeSpanishLoaded()
    await answer(0, refused)
    expect(lang()).toBe('ta')
    // as while any language downloads, the selector shows what was asked for (A-3)
    expect(select().value).toBe('es')
    expect(select()).toHaveAttribute('aria-busy', 'true')
    expect(byId('language-error')).toHaveTextContent(
      ta.parentArea.languageNotSaved,
    )
    expect(byId('language-saving')).not.toBeInTheDocument()
    expect(byId('language-saved')).not.toBeInTheDocument()
    expect(notice()).not.toBeInTheDocument() // still downloading
    await bundles.fail('es')
    expectScreen('ta')
    expectNotice('Español', 'ta')
    expect(byId('language-error')).toBeInTheDocument()
    expect(byId('language-saved')).not.toBeInTheDocument()
    expect(copy()).toBe('"es"')
    expect(writes(fake)).toEqual(['ta'])
  })

  it('shows the saved language on a later visit once it can be downloaded', async () => {
    const { answer } = await refusedBeforeSpanishLoaded()
    await answer(0, refused)
    await bundles.fail('es')
    fireEvent.click(screen.getByText('probe-child'))
    await flush()
    fireEvent.click(screen.getByText('probe-account'))
    await screen.findByTestId('language-select')
    await bundles.arrive('es')
    expectScreen('es')
  })

  it('reports it, and Try again brings it back', async () => {
    const { fake, answer } = await refusedBeforeSpanishLoaded()
    await answer(0, refused)
    await bundles.fail('es')
    expectNotice('Español', 'ta')
    expect(byId('language-error')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('language-retry'))
    await bundles.arrive('es')
    expectScreen('es')
    expect(notice()).not.toBeInTheDocument()
    expect(writes(fake)).toEqual(['ta'])
  })

  it('keeps the newer notice, goes on saying "not saved", and tries it again at the next choice', async () => {
    const { answer } = await refusedBeforeSpanishLoaded()
    choose('ml')
    await answer(0, refused)
    await bundles.fail('ml')
    await bundles.fail('es')
    expectNotice('മലയാളം', 'ta')
    expect(byId('language-error')).toBeInTheDocument()
    choose('hi')
    expect(byId('language-error')).toBeInTheDocument()
    await bundles.arrive('es')
    expect(lang()).toBe('es')
    await bundles.fail('hi')
    expectScreen('es')
    expectNotice('हिन्दी', 'es')
  })
})

describe('a language is not presented as saved before the account confirms it (D2)', () => {
  it('says it is saving until the answer', async () => {
    const fake = await openSpanish()
    const answer = heldSaves(fake)
    choose('ta')
    expect(byId('language-saving')).not.toBeInTheDocument()
    await bundles.arrive('ta')
    expect(byId('language-saving')).toHaveTextContent(
      ta.parentArea.languageSaving,
    )
    expect(byId('language-saving')).toHaveAttribute('role', 'status')
    expect(byId('language-saved')).not.toBeInTheDocument()
    await answer(0, saved('ta'))
    expect(byId('language-saving')).not.toBeInTheDocument()
    expect(byId('language-saved')).toBeInTheDocument()
  })

  it('still says so after leaving and returning while the answer is outstanding', async () => {
    const fake = await openSpanish()
    const answer = heldSaves(fake)
    choose('ta')
    await bundles.arrive('ta')
    fireEvent.click(screen.getByText('probe-child'))
    fireEvent.click(screen.getByText('probe-account'))
    await screen.findByTestId('language-select')
    await flush()
    expectScreen('ta')
    expect(byId('language-saving')).toBeInTheDocument()
    await answer(0, refused)
    expectScreen('es')
    expect(byId('language-saving')).not.toBeInTheDocument()
    expect(byId('language-error')).toBeInTheDocument()
  })
})

// A-7. In a browser the address changes before the next screen asks for its language, and a download can end
// in between. Leaving gives the choice up at once. A next screen that asks for the same language shows it
// without a gap to time.
describe('leaving the account area while a choice is downloading', () => {
  it('gives the choice up: it is shown if that page asks for it, and never saved', async () => {
    const fake = await openSpanish()
    choose('ta')
    fireEvent.click(screen.getByText('probe-child'))
    await bundles.arrive('ta')
    expect(screen.getByTestId('location').textContent).toBe('/ta/parents')
    expect(lang()).toBe('ta')
    expect(writes(fake)).toEqual([])
  })
})

describe('a change of user while a choice is unsettled', () => {
  const become = async (fake: FakeClient, user: typeof OTHER | null) =>
    act(async () => {
      fake.__setSession(user ? { user } : null)
      fake.__emit(user ? 'SIGNED_IN' : 'SIGNED_OUT', user ? { user } : null)
      await new Promise((done) => setTimeout(done, 0))
    })

  it('the next account never receives the earlier download', async () => {
    const fake = await openSpanish()
    choose('ml')
    fake.__account.language = 'hi'
    await become(fake, OTHER)
    await bundles.arrive('hi')
    await bundles.arrive('ml')
    expectScreen('hi')
    expect(notice()).not.toBeInTheDocument()
    expect(writes(fake)).toEqual([])
  })

  it('the next account does not see the earlier failure', async () => {
    const fake = await openSpanish()
    choose('ml')
    await bundles.fail('ml')
    fake.__account.language = 'hi'
    await become(fake, OTHER)
    await bundles.arrive('hi')
    expectScreen('hi')
    expect(notice()).not.toBeInTheDocument()
    expect(byId('language-error')).not.toBeInTheDocument()
  })

  // T-4: an account with no language of its own leads to the same screen language as before the choice, so
  // nothing would ask again later: only the change of user can drop the earlier account's unfinished language.
  describe.each([
    [
      'holds no choice',
      async (fake: FakeClient) => {
        fake.__account.language = 'en'
        fake.__account.language_selected_at = null
      },
    ],
    [
      'cannot be read',
      async (fake: FakeClient) => {
        fake.__answerParentsRead(async () => refused)
      },
    ],
    [
      'has not been read yet',
      async (fake: FakeClient) => {
        fake.__answerParentsRead(() => new Promise(() => undefined))
      },
    ],
  ])('and the next account %s', (_name, account) => {
    /** A grown-up with no saved language, English on screen; their choice does not settle. */
    async function openUnchosen() {
      const fake = fakeClient({ sessionUser: PARENT, account: unmarked })
      mount(fake)
      await screen.findByTestId('language-select')
      await flush()
      expectScreen('en')
      return fake
    }

    it('it does not inherit the earlier download', async () => {
      const fake = await openUnchosen()
      choose('ml')
      expect(select().value).toBe('ml')
      await account(fake)
      await become(fake, OTHER)
      // at once, not only when the download ends
      expect(select().value).toBe('en')
      expect(select()).toHaveAttribute('aria-busy', 'false')
      await bundles.arrive('ml')
      expectScreen('en')
      expect(notice()).not.toBeInTheDocument()
      expect(byId('language-saving')).not.toBeInTheDocument()
      expect(byId('language-saved')).not.toBeInTheDocument()
      expect(writes(fake)).toEqual([])
    })

    it('it does not inherit the earlier failure', async () => {
      const fake = await openUnchosen()
      choose('ml')
      await bundles.fail('ml')
      expectNotice('മലയാളം', 'en')
      await account(fake)
      await become(fake, OTHER)
      expectScreen('en')
      expect(notice()).not.toBeInTheDocument()
      expect(writes(fake)).toEqual([])
    })
  })

  it('the next account inherits neither the unanswered save nor its message', async () => {
    const fake = await openSpanish()
    const answer = heldSaves(fake)
    choose('ta')
    await bundles.arrive('ta')
    expect(byId('language-saving')).toBeInTheDocument()
    fake.__account.language = 'en'
    fake.__account.language_selected_at = null
    await become(fake, OTHER)
    expectScreen('en')
    expect(byId('language-saving')).not.toBeInTheDocument()
    await answer(0, saved('ta'))
    expectScreen('en')
    expect(byId('language-saved')).not.toBeInTheDocument()
    expect(byId('language-error')).not.toBeInTheDocument()
    expect(copy()).toBeNull()
  })

  it('sign-out keeps the language on screen, whatever was still downloading', async () => {
    const fake = await openSpanish()
    choose('ml')
    await become(fake, null)
    await bundles.arrive('ml')
    expect(lang()).toBe('es')
    expect(writes(fake)).toEqual([])
  })
})

describe('keyboard focus stays somewhere useful after Try again (L-2)', () => {
  const press = (id: string) => {
    const button = screen.getByTestId(id)
    act(() => button.focus())
    fireEvent.click(button)
  }

  it.each([
    ['a child page', '/en/parents', 'ui-language'],
    ['the account area', '/parent', 'language-select'],
  ])(
    'on %s it stays on the button, then moves to the language selector',
    async (_name, path, selectorId) => {
      const fake = fakeClient({ sessionUser: PARENT, account: unmarked })
      mount(fake, path)
      const control = await screen.findByTestId(selectorId)
      await flush()
      fireEvent.change(control, { target: { value: 'ml' } })
      await bundles.fail('ml')
      press('language-retry')
      const retry = screen.getByTestId('language-retry')
      expect(retry).toHaveFocus()
      expect(retry).toHaveAttribute('aria-disabled', 'true')
      expect(notice()).toHaveTextContent(en.common.loading)
      await bundles.fail('ml')
      expect(screen.getByTestId('language-retry')).toHaveFocus()
      expect(screen.getByTestId('language-retry')).toHaveAttribute(
        'aria-disabled',
        'false',
      )
      expectNotice('മലയാളം', 'en')
      press('language-retry')
      await bundles.arrive('ml')
      expect(notice()).not.toBeInTheDocument()
      expect(screen.getByTestId(selectorId)).toHaveFocus()
    },
  )

  it('does not pull a reader back who has moved on while it was trying', async () => {
    mount(fakeClient({ sessionUser: null }), '/en/parents')
    fireEvent.change(await screen.findByTestId('ui-language'), {
      target: { value: 'ml' },
    })
    await bundles.fail('ml')
    press('language-retry')
    const elsewhere = screen.getByRole('navigation').querySelector('a')!
    act(() => elsewhere.focus())
    await bundles.arrive('ml')
    expect(elsewhere).toHaveFocus()
  })

  it('on a screen without a selector it moves to the main content', async () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['ml-IN'])
    mount(fakeClient({ sessionUser: null }))
    await screen.findByTestId('sign-in')
    await bundles.fail('ml')
    press('language-retry')
    await bundles.arrive('ml')
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('retrying the account read moves to the language selector', async () => {
    const fake = fakeClient({ sessionUser: PARENT, account: unmarked })
    fake.__answerParentsRead(async () => refused)
    mount(fake)
    await screen.findByTestId('language-read-error')
    press('language-read-retry')
    await screen.findByTestId('language-read-error')
    expect(select()).toHaveFocus()
  })
})

describe('moving / to the saved language leaves focus alone (L-3)', () => {
  /** `/` has opened in English; the account has not answered yet. */
  async function openStart() {
    const fake = fakeClient({ sessionUser: PARENT, account: chosen('ta') })
    const read = heldReads(fake)
    mount(fake, '/')
    await waitFor(() =>
      expect(screen.getByTestId('location').textContent).toBe('/en'),
    )
    await flush()
    return async () => {
      await read(0, row(chosen('ta')))
      await bundles.arrive('ta')
      expect(screen.getByTestId('location').textContent).toBe('/ta')
    }
  }

  it.each([
    ['the header', () => screen.getByTestId('ui-language')],
    ['the page content', () => screen.getByRole('main').querySelector('a')!],
  ])('a reader in %s stays where they are', async (_where, find) => {
    const correct = await openStart()
    await waitFor(() => expect(find()).toBeTruthy())
    const element = find() as HTMLElement
    act(() => element.focus())
    await correct()
    expect(element).toHaveFocus()
  })

  it('a navigation the reader asks for still moves focus to the content', async () => {
    const correct = await openStart()
    await correct()
    expect(screen.getByRole('main')).not.toHaveFocus()
    fireEvent.click(screen.getByRole('link', { name: ta.nav.parents }))
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
    fireEvent.change(screen.getByTestId('ui-language'), {
      target: { value: 'en' },
    })
    await waitFor(() => expect(screen.getByRole('main')).toHaveFocus())
    expect(screen.getByTestId('location').textContent).toBe('/en/parents')
  })
})
