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
import ta from '../i18n/locales/ta/common.json'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { holdBundles, readRealBundles, resetLanguage } from '../test/bundles'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'
import { dataValue, item } from '../test/fakeRepo'

// I18N-9 and ACC-10: getting past requests that never end (A-5), reading the account again (D7) while a choice
// is outstanding, and letting go of a language the screens were kept on (milestone §13.2).
const PARENT = { id: 'parent-1', email: 'parent@example.com' }
const strings = { en, es, ta } as const
type Code = keyof typeof strings
let bundles: ReturnType<typeof holdBundles>

const chosen = (language: string) => ({
  language,
  language_selected_at: '2026-11-27T10:00:00+00:00',
})
const row = (account: object) => ({
  data: [{ id: PARENT.id, ...account }],
  error: null,
})
const noRow = { data: [], error: null }

function Probe() {
  const location = useLocation()
  const navigate = useNavigate()
  return (
    <>
      <span data-testid="location">{location.pathname}</span>
      <button onClick={() => navigate('/en/parents')}>probe-child</button>
      <button onClick={() => navigate('/parent')}>probe-account</button>
      <button onClick={() => navigate('/')}>probe-start</button>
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
const press = async (name: string) => {
  fireEvent.click(screen.getByText(name))
  await flush()
}
const writes = (fake: FakeClient) => fake.__calls.updates.map((u) => u.language)
const lang = () => document.documentElement.lang
const path = () => screen.getByTestId('location').textContent
const notice = () => byId('language-load-error')
const copy = () => window.localStorage.getItem('wonderiva.uiLang')

/** The whole account screen is in one language, and its selector says the same. */
function expectScreen(code: Code) {
  expect(lang()).toBe(code)
  expect(screen.getByTestId('parent-area')).toHaveTextContent(
    strings[code].parentArea.title,
  )
  expect(select().value).toBe(code)
}

/** Requests that end when the test says, in the order they were made. */
function held<T>(register: (answer: (value: T) => Promise<unknown>) => void) {
  const waiting: Array<{ end: (value?: unknown) => void; request: T }> = []
  register(
    (request) =>
      new Promise((resolve) =>
        waiting.push({ end: resolve as never, request }),
      ),
  )
  const made = (index: number) =>
    waitFor(() => expect(waiting.length).toBeGreaterThan(index))
  const answer = async (index: number, value: (request: T) => unknown) => {
    await made(index)
    await act(async () => {
      waiting[index]!.end(value(waiting[index]!.request))
      await new Promise((done) => setTimeout(done, 0))
    })
  }
  return { made, answer }
}

/** Writes on their way to the database, each applied there (or refused) when the test says. */
function heldWrites(fake: FakeClient) {
  const writes_ = held<{ apply: () => unknown }>(fake.__answerParents as never)
  return {
    made: writes_.made,
    store: (index: number) => writes_.answer(index, (w) => w.apply()),
    refuse: (index: number) => writes_.answer(index, () => noRow),
  }
}

function heldReads(fake: FakeClient) {
  const reads = held<void>(fake.__answerParentsRead as never)
  return {
    made: reads.made,
    find: (index: number, language: string) =>
      reads.answer(index, () => row(chosen(language))),
    fail: (index: number) => reads.answer(index, () => noRow),
  }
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

const attempts = (code: string) =>
  bundles.spy.mock.calls.filter(([c]) => c === code).length

// F1: nothing ends the first request. Only the reader's next choice can get round it.
describe('a download that never ends does not block later choices (A-5)', () => {
  it('choosing the language again, after another one, downloads, shows and saves it', async () => {
    const fake = fakeClient({ sessionUser: PARENT })
    mount(fake)
    await screen.findByTestId('language-select')
    await flush()
    choose('ta') // never answered
    expect(select()).toHaveAttribute('aria-busy', 'true')
    choose('en')
    await flush()
    choose('ta')
    expect(attempts('ta')).toBe(2)
    await bundles.arrive('ta', 1)
    expectScreen('ta')
    expect(select()).toHaveAttribute('aria-busy', 'false')
    expect(byId('language-saved')).toBeInTheDocument()
    expect(fake.__account.language).toBe('ta')
    expect(writes(fake)).toEqual(['en', 'ta'])
    // the first download arriving at last changes nothing and writes nothing
    await bundles.arrive('ta')
    expectScreen('ta')
    expect(writes(fake)).toEqual(['en', 'ta'])
  })

  it('a further attempt that fails is reported, and Try again makes another', async () => {
    const fake = fakeClient({ sessionUser: PARENT })
    mount(fake)
    await screen.findByTestId('language-select')
    await flush()
    choose('ta')
    choose('en')
    await flush()
    choose('ta')
    await bundles.fail('ta', 1)
    expect(notice()).toBeInTheDocument()
    expectScreen('en')
    fireEvent.click(screen.getByTestId('language-retry'))
    expect(attempts('ta')).toBe(3)
    await bundles.arrive('ta', 1)
    expectScreen('ta')
    expect(fake.__account.language).toBe('ta')
  })

  it('leaving, returning and choosing it again also gets round it', async () => {
    const fake = fakeClient({ sessionUser: PARENT })
    mount(fake)
    await screen.findByTestId('language-select')
    await flush()
    choose('ta')
    await press('probe-child')
    await press('probe-account')
    await screen.findByTestId('language-select')
    choose('ta')
    expect(attempts('ta')).toBe(2)
    await bundles.arrive('ta', 1)
    expectScreen('ta')
    expect(writes(fake)).toEqual(['ta'])
  })

  it('on a child page, choosing another language and back downloads it again', async () => {
    mount(fakeClient({ sessionUser: null }), '/en/parents')
    const header = await screen.findByTestId('ui-language')
    for (const code of ['ta', 'en', 'ta'])
      fireEvent.change(header, { target: { value: code } })
    await flush()
    expect(attempts('ta')).toBe(2)
    await bundles.arrive('ta', 1)
    expect(lang()).toBe('ta')
    expect(path()).toBe('/ta/parents')
  })
})

describe('a save that is never answered does not block later choices (F1)', () => {
  it('stores the later choice, and the earlier write cannot replace it when it arrives', async () => {
    const fake = fakeClient({ sessionUser: PARENT, account: chosen('es') })
    mount(fake)
    await screen.findByTestId('language-select')
    await bundles.arrive('es')
    await flush()
    const database = heldWrites(fake)
    choose('ta')
    await bundles.arrive('ta')
    await database.made(0)
    choose('en')
    await database.made(1)
    await database.store(1)
    expect(byId('language-saved')).toBeInTheDocument()
    expectScreen('en')
    await database.store(0) // arrives after the newer one
    expect(fake.__account.language).toBe('en')
    expectScreen('en')
    expect(byId('language-saved')).toBeInTheDocument()
    expect(byId('language-saving')).not.toBeInTheDocument()
    expect(copy()).toBe('"en"')
    expect(writes(fake)).toEqual(['ta', 'en'])
  })

  it('a write that arrives after another device has chosen does not replace that choice', async () => {
    const fake = fakeClient({ sessionUser: PARENT, account: chosen('es') })
    mount(fake)
    await screen.findByTestId('language-select')
    await bundles.arrive('es')
    await flush()
    const database = heldWrites(fake)
    choose('ta')
    await bundles.arrive('ta')
    await database.made(0)
    fake.__account.language = 'en'
    fake.__account.language_selected_at = '2026-11-28T09:00:00.5+00:00'
    await database.store(0)
    expect(fake.__account.language).toBe('en')
    expect(writes(fake)).toEqual(['ta'])
    expect(byId('language-error')).toBeInTheDocument()
    expect(byId('language-saved')).not.toBeInTheDocument()
    expectScreen('es') // what this screen last knew the account to hold
  })

  it('a version lookup that is never answered does not block a later save', async () => {
    const fake = fakeClient({ sessionUser: PARENT })
    mount(fake)
    await screen.findByTestId('language-select')
    await flush()
    const looking = held<void>(fake.__answerParentsVersion as never)
    choose('ta')
    await bundles.arrive('ta')
    await looking.made(0)
    fake.__answerParentsVersion(null)
    choose('en')
    await flush()
    expect(byId('language-saved')).toBeInTheDocument()
    expect(fake.__account.language).toBe('en')
    expect(writes(fake)).toEqual(['en'])
  })

  it('a save that cannot look up the version is not saved, and says so', async () => {
    const fake = fakeClient({ sessionUser: PARENT })
    fake.__answerParentsVersion(async () => noRow)
    mount(fake)
    await screen.findByTestId('language-select')
    await flush()
    choose('ta')
    await bundles.arrive('ta')
    expect(byId('language-error')).toBeInTheDocument()
    expect(byId('language-saved')).not.toBeInTheDocument()
    expect(writes(fake)).toEqual([])
    expect(lang()).toBe('en')
  })

  it('leaving releases the screen once the latest save is answered, whatever is still on its way', async () => {
    const fake = fakeClient({ sessionUser: PARENT, account: chosen('es') })
    mount(fake)
    await screen.findByTestId('language-select')
    await bundles.arrive('es')
    await flush()
    const database = heldWrites(fake)
    choose('ta')
    await bundles.arrive('ta')
    choose('en')
    await database.made(1)
    await database.store(1) // 'ta' is never answered
    choose('es')
    await database.made(2)
    await database.store(2)
    choose('ta') // chosen, shown, and then fails to save
    await database.made(3)
    await database.refuse(3)
    expect(byId('language-error')).toBeInTheDocument()
    await press('probe-child')
    await press('probe-account')
    await screen.findByTestId('language-select')
    await flush()
    expectScreen('es')
    expect(byId('language-saving')).not.toBeInTheDocument()
  })
})

// F3 (I18N-9 item 6): reading the account again must not undo a choice that is still being saved.
describe('retrying the account read while a save is outstanding', () => {
  /** The read has failed, Tamil is chosen and shown, its write is on the way, and Retry has been pressed. */
  async function retryWhileSaving() {
    const fake = fakeClient({ sessionUser: PARENT, account: chosen('es') })
    fake.__answerParentsRead(async () => noRow)
    mount(fake)
    await screen.findByTestId('language-read-error')
    const database = heldWrites(fake)
    choose('ta')
    await bundles.arrive('ta')
    await database.made(0)
    const reads = heldReads(fake)
    fireEvent.click(screen.getByTestId('language-read-retry'))
    await flush()
    return { fake, database, reads }
  }
  const expectSaving = () => {
    expectScreen('ta')
    expect(byId('language-saving')).toHaveTextContent(
      ta.parentArea.languageSaving,
    )
    expect(byId('language-saved')).not.toBeInTheDocument()
    expect(byId('language-error')).not.toBeInTheDocument()
  }
  const expectSaved = (fake: FakeClient) => {
    expectScreen('ta')
    expect(byId('language-saved')).toBeInTheDocument()
    expect(byId('language-saving')).not.toBeInTheDocument()
    expect(byId('language-error')).not.toBeInTheDocument()
    expect(byId('language-read-error')).not.toBeInTheDocument()
    expect(fake.__account.language).toBe('ta')
    expect(copy()).toBe('"ta"')
  }
  const expectNotSaved = () => {
    expect(byId('language-error')).toBeInTheDocument()
    expect(byId('language-saved')).not.toBeInTheDocument()
    expect(byId('language-saving')).not.toBeInTheDocument()
  }

  it('keeps the chosen language and goes on saying it is being saved', async () => {
    await retryWhileSaving()
    expectSaving()
    expect(bundles.pending()).toEqual([])
  })

  it('read answered, then save confirmed', async () => {
    const { fake, database, reads } = await retryWhileSaving()
    await reads.find(0, 'es') // what the account held before the save
    expectSaving()
    await database.store(0)
    expectSaved(fake)
  })

  it('read answered, then save refused', async () => {
    const { database, reads } = await retryWhileSaving()
    await reads.find(0, 'es')
    expectSaving()
    await database.refuse(0)
    await bundles.arrive('es')
    expectScreen('es')
    expectNotSaved()
    expect(copy()).toBe('"es"')
  })

  it('read failed, then save confirmed', async () => {
    const { fake, database, reads } = await retryWhileSaving()
    await reads.fail(0)
    expect(byId('language-read-error')).toBeInTheDocument()
    expectSaving()
    expect(copy()).toBeNull()
    await database.store(0)
    expectSaved(fake)
  })

  it('read failed, then save refused', async () => {
    const { database, reads } = await retryWhileSaving()
    await reads.fail(0)
    expectSaving()
    await database.refuse(0)
    expectScreen('en') // nothing is known to be saved
    expectNotSaved()
    expect(byId('language-read-error')).toBeInTheDocument()
    expect(copy()).toBeNull()
  })

  it.each(['answered', 'failed'])(
    'save confirmed, then read %s late: the confirmed save stands',
    async (how) => {
      const { fake, database, reads } = await retryWhileSaving()
      await database.store(0)
      expectSaved(fake)
      if (how === 'answered') await reads.find(0, 'es')
      else await reads.fail(0)
      expectSaved(fake)
      expect(bundles.pending()).toEqual([])
    },
  )

  it('save refused, then read answered: shows what the account holds, still not saved', async () => {
    const { database, reads } = await retryWhileSaving()
    await database.refuse(0)
    expectScreen('en')
    expectNotSaved()
    await reads.find(0, 'es')
    await bundles.arrive('es')
    expectScreen('es')
    expectNotSaved()
  })

  it('save refused, then read failed: not saved, and the read is reported', async () => {
    const { database, reads } = await retryWhileSaving()
    await database.refuse(0)
    await reads.fail(0)
    expectScreen('en')
    expectNotSaved()
    expect(byId('language-read-error')).toBeInTheDocument()
  })

  it.each(['answered', 'failed'])(
    'with the choice still downloading, a read %s neither moves the screen nor drops the choice',
    async (how) => {
      const fake = fakeClient({ sessionUser: PARENT, account: chosen('es') })
      fake.__answerParentsRead(async () => noRow)
      mount(fake)
      await screen.findByTestId('language-read-error')
      choose('ta')
      const reads = heldReads(fake)
      fireEvent.click(screen.getByTestId('language-read-retry'))
      await flush()
      if (how === 'answered') await reads.find(0, 'es')
      else await reads.fail(0)
      expect(lang()).toBe('en')
      expect(select().value).toBe('ta')
      expect(select()).toHaveAttribute('aria-busy', 'true')
      expect(bundles.pending()).toEqual(['ta'])
      await bundles.arrive('ta')
      expectScreen('ta')
      expect(byId('language-saved')).toBeInTheDocument()
      expect(fake.__account.language).toBe('ta')
    },
  )
})

// T-1: behaviour (c). A choice that fails before the saved language appears keeps the earlier language on the
// screens, with its notice, until the reader leaves or asks for the account to be read again.
describe('the earlier language is kept after a failed choice, and then let go', () => {
  /** English on screen, the account still being read, and the choice of Malayalam failed. */
  async function failedBeforeRead() {
    const fake = fakeClient({ sessionUser: PARENT, account: chosen('ta') })
    const reads = heldReads(fake)
    mount(fake)
    await screen.findByTestId('language-select')
    choose('ml')
    await bundles.fail('ml')
    return { fake, reads }
  }
  const expectKept = () => {
    expectScreen('en')
    expect(notice()).toBeInTheDocument()
    expect(bundles.pending()).toEqual([])
  }

  it('keeps it, with the notice, when the account answers', async () => {
    const { reads } = await failedBeforeRead()
    await reads.find(0, 'ta')
    expectKept()
  })

  it('lets it go on leaving: the next visit shows the saved language', async () => {
    const { fake, reads } = await failedBeforeRead()
    await reads.find(0, 'ta')
    expectKept()
    await press('probe-child')
    await press('probe-account')
    await screen.findByTestId('language-select')
    await bundles.arrive('ta')
    expectScreen('ta')
    expect(notice()).not.toBeInTheDocument()
    expect(writes(fake)).toEqual([])
  })

  it('lets it go on leaving: the start page opens in the saved language', async () => {
    const { reads } = await failedBeforeRead()
    await reads.find(0, 'ta')
    await press('probe-child')
    await press('probe-start')
    expect(path()).toBe('/ta')
    await bundles.arrive('ta')
    expect(lang()).toBe('ta')
  })

  it('lets it go on Retry of the account read, keeping the notice', async () => {
    const { fake, reads } = await failedBeforeRead()
    await reads.fail(0)
    expectKept()
    fireEvent.click(screen.getByTestId('language-read-retry'))
    await reads.find(1, 'ta')
    await bundles.arrive('ta')
    expectScreen('ta')
    expect(notice()).toHaveTextContent(
      ta.common.languageFailed.replace('{{language}}', 'മലയാളം'),
    )
    expect(writes(fake)).toEqual([])
  })
})

// B-16 and D7 on the password reset page. The page has no notice about a failed read: D7 places one in the
// grown-up area, and none is asserted or ruled out here.
describe('the password reset page while the saved language is slow or cannot be read', () => {
  async function openReset(read: (fake: FakeClient) => void) {
    const fake = fakeClient({ sessionUser: null, account: chosen('es') })
    read(fake)
    mount(fake, '/parent/reset')
    await screen.findByTestId('reset-invalid')
    fake.__setSession({ user: PARENT })
    await act(async () => fake.__emit('PASSWORD_RECOVERY', { user: PARENT }))
    const input = await screen.findByTestId('new-password-input')
    return { fake, input }
  }
  async function submitAndSucceed(fake: FakeClient) {
    fireEvent.click(screen.getByTestId('reset-submit'))
    await screen.findByTestId('reset-done')
    expect(fake.auth.updateUser).toHaveBeenCalledWith({
      password: 'brand-new-password-1',
    })
  }
  const type = (input: HTMLElement) =>
    fireEvent.change(input, { target: { value: 'brand-new-password-1' } })

  it('works in the browser language while the read is pending, and keeps what was typed when it answers', async () => {
    let reads!: ReturnType<typeof heldReads>
    const { fake, input } = await openReset((f) => (reads = heldReads(f)))
    await reads.made(0)
    expect(lang()).toBe('en')
    expect(input).toBeEnabled()
    act(() => input.focus())
    type(input)
    await reads.find(0, 'es')
    await bundles.arrive('es')
    expect(lang()).toBe('es')
    expect(screen.getByTestId('reset-password')).toHaveTextContent(
      es.auth.resetTitle,
    )
    expect(screen.getByTestId('new-password-input')).toBe(input)
    expect(input).toHaveValue('brand-new-password-1')
    expect(input).toHaveFocus()
    await submitAndSucceed(fake)
    expect(writes(fake)).toEqual([])
  })

  it('can set the password while the read is still pending', async () => {
    const { fake, input } = await openReset((f) => void heldReads(f))
    type(input)
    await submitAndSucceed(fake)
    expect(lang()).toBe('en')
  })

  it('keeps the browser language and works when the read fails, showing no database text', async () => {
    const { fake, input } = await openReset((f) =>
      f.__answerParentsRead(async () => ({
        data: null,
        error: { message: 'permission denied for table parents' },
      })),
    )
    await flush()
    expect(lang()).toBe('en')
    expect(document.body.textContent).not.toContain('permission denied')
    type(input)
    await submitAndSucceed(fake)
    expect(bundles.pending()).toEqual([])
    expect(writes(fake)).toEqual([])
  })
})
