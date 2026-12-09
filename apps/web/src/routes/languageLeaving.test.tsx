import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { BrowserRouter, Link, useNavigate } from 'react-router-dom'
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
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { holdBundles, readRealBundles, resetLanguage } from '../test/bundles'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'
import { dataValue, item } from '../test/fakeRepo'

// I18N-9 A-7: a download that ends in the same task as the reader leaving the account area, before React has
// taken the navigation in. Real browser history (BrowserRouter), and no `act` around the moment itself, so that
// the download's continuation runs between the navigation and the render, as it can in a browser.
const PARENT = { id: 'parent-1', email: 'parent@example.com' }
const OTHER = { id: 'parent-2', email: 'other@example.com' }
let bundles: ReturnType<typeof holdBundles>

const chosen = (language: string) => ({
  language,
  language_selected_at: '2026-11-27T10:00:00+00:00',
})

function Probe() {
  const navigate = useNavigate()
  const go =
    (to: string, replace = false) =>
    () =>
      void navigate(to, { replace })
  return (
    <>
      <Link to="/ta/parents" data-testid="probe-in-page">
        in-page
      </Link>
      <button data-testid="probe-redirect" onClick={go('/en/parents', true)}>
        redirect
      </button>
      <button data-testid="probe-query" onClick={go('/parent?section=2')}>
        query
      </button>
      <button data-testid="probe-slash" onClick={go('/parent/')}>
        slash
      </button>
      <button data-testid="probe-reset" onClick={go('/parent/reset')}>
        reset
      </button>
    </>
  )
}

function mount(fake: FakeClient) {
  return render(
    <BrowserRouter>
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
    </BrowserRouter>,
  )
}

const flush = () => act(() => new Promise<void>((done) => setTimeout(done, 0)))
const byId = (id: string) => screen.queryByTestId(id)
const select = () => screen.getByTestId('language-select') as HTMLSelectElement
const writes = (fake: FakeClient) => fake.__calls.updates.map((u) => u.language)
const lang = () => document.documentElement.lang
const path = () => window.location.pathname

/** The account area, in English (nothing saved) or in the saved Spanish, with Tamil chosen and downloading. */
async function choosingTamil(saved: 'none' | 'es') {
  window.history.pushState({}, '', '/en/parents')
  window.history.pushState({}, '', '/parent')
  const fake = fakeClient({
    sessionUser: PARENT,
    ...(saved === 'es' ? { account: chosen('es') } : {}),
  })
  mount(fake)
  await screen.findByTestId('language-select')
  if (saved === 'es') await bundles.arrive('es')
  await flush()
  fireEvent.change(select(), { target: { value: 'ta' } })
  return fake
}

/**
 * Runs `moment` as the browser would: one task, outside React's test batching. Then waits until `takenIn` holds,
 * the sign that React has taken the moment in, and lets everything that started finish.
 */
async function inOneTask(moment: () => void, takenIn: () => void) {
  const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
  const before = environment.IS_REACT_ACT_ENVIRONMENT
  environment.IS_REACT_ACT_ENVIRONMENT = false
  try {
    moment()
    await waitFor(takenIn)
  } finally {
    environment.IS_REACT_ACT_ENVIRONMENT = before
  }
  await flush()
  await flush()
}

const areaGone = () => expect(byId('parent-area')).not.toBeInTheDocument()
const signInShown = () => expect(byId('sign-in')).toBeInTheDocument()

const click = (id: string) => screen.getByTestId(id).click()
const headerLink = () =>
  screen.getByRole('link', { name: new RegExp(en.nav.backToChild, 'i') })

beforeAll(readRealBundles)
beforeEach(async () => {
  await resetLanguage()
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US'])
  bundles = holdBundles()
})
afterEach(async () => {
  await bundles.drain()
  vi.restoreAllMocks()
  window.history.pushState({}, '', '/')
})

describe('a download ending in the same task as leaving the account area (A-7)', () => {
  /** Leaves in the same task as the download ends, in either order. */
  async function leaveAndArrive(
    order: 'download first' | 'navigation first',
    leave: () => void,
  ) {
    await inOneTask(() => {
      if (order === 'download first') bundles.release('ta')
      leave()
      if (order === 'navigation first') bundles.release('ta')
      // the moment this is about: React has not yet taken the navigation in
      expect(byId('parent-area')).toBeInTheDocument()
    }, areaGone)
  }

  describe.each(['download first', 'navigation first'] as const)(
    '%s',
    (order) => {
      it.each([
        ['none', '/en'],
        ['es', '/es'],
      ] as const)(
        'the header link: nothing is saved and the start page keeps its language (saved: %s)',
        async (saved, start) => {
          const fake = await choosingTamil(saved)
          if (saved === 'es') {
            // the link is worded in Spanish here
            await leaveAndArrive(order, () =>
              (
                screen
                  .getByTestId('parent-area')
                  .querySelector('header a') as HTMLElement
              ).click(),
            )
            await bundles.drain()
          } else await leaveAndArrive(order, () => headerLink().click())
          expect(path()).toBe(start)
          expect(lang()).toBe(saved === 'es' ? 'es' : 'en')
          expect(writes(fake)).toEqual([])
          expect(fake.__account.language).toBe(saved === 'es' ? 'es' : 'en')
        },
      )

      it('a link in the page: the destination language only, nothing saved', async () => {
        const fake = await choosingTamil('none')
        await leaveAndArrive(order, () => click('probe-in-page'))
        expect(path()).toBe('/ta/parents')
        expect(lang()).toBe('ta') // the destination asks for it
        expect(writes(fake)).toEqual([])
        expect(window.localStorage.getItem('wonderiva.uiLang')).toBeNull()
      })

      it('a redirect by the program: nothing is shown or saved', async () => {
        const fake = await choosingTamil('none')
        await leaveAndArrive(order, () => click('probe-redirect'))
        expect(path()).toBe('/en/parents')
        expect(lang()).toBe('en')
        expect(byId('language-load-error')).not.toBeInTheDocument()
        expect(writes(fake)).toEqual([])
      })
    },
  )

  it('the browser’s Back button: nothing is shown or saved', async () => {
    const fake = await choosingTamil('none')
    let stillOnScreen: boolean | undefined
    await inOneTask(() => {
      window.addEventListener(
        'popstate',
        () => {
          bundles.release('ta')
          stillOnScreen = !!byId('parent-area')
        },
        { once: true },
      )
      window.history.back()
    }, areaGone)
    expect(stillOnScreen, 'React had not yet taken Back in').toBe(true)
    expect(path()).toBe('/en/parents')
    expect(bundles.pending()).toEqual([])
    expect(lang()).toBe('en')
    expect(writes(fake)).toEqual([])
  })

  // Sign-out does not change the address: the account area gives way to the sign-in screen.
  it.each(['sign-out', 'another account signing in'])(
    '%s: the earlier choice is neither shown nor saved',
    async (how) => {
      const fake = await choosingTamil('none')
      const next = how === 'sign-out' ? null : { user: OTHER }
      await inOneTask(
        () => {
          fake.__setSession(next)
          fake.__emit(next ? 'SIGNED_IN' : 'SIGNED_OUT', next)
          bundles.release('ta')
          expect(byId('parent-area')).toBeInTheDocument()
        },
        // signed out: the sign-in screen; another account: its saved language is asked for
        next
          ? () => expect(fake.__calls.reads).toContain(OTHER.id)
          : signInShown,
      )
      expect(lang()).toBe('en')
      expect(writes(fake)).toEqual([])
      expect(byId('language-saving')).not.toBeInTheDocument()
    },
  )

  it('the Sign out button, with the client’s answer arriving as the download ends', async () => {
    const fake = await choosingTamil('none')
    // as the real client does: the event comes later, from the request's own task
    fake.auth.signOut.mockImplementation(
      () =>
        new Promise((resolve) =>
          setTimeout(() => {
            fake.__setSession(null)
            fake.__emit('SIGNED_OUT', null)
            bundles.release('ta')
            resolve({ error: null })
          }, 0),
        ),
    )
    await inOneTask(() => click('sign-out'), signInShown)
    expect(lang()).toBe('en')
    expect(writes(fake)).toEqual([])
  })
})

describe('moving within the grown-up area is not leaving it', () => {
  it.each(['probe-query', 'probe-slash', 'probe-reset'])(
    'a download ending in the same task as %s is shown and saved',
    async (id) => {
      const fake = await choosingTamil('none')
      await inOneTask(
        () => {
          click(id)
          bundles.release('ta')
        },
        () => expect(writes(fake)).toEqual(['ta']),
      )
      expect(path().startsWith('/parent')).toBe(true)
      expect(lang()).toBe('ta')
      expect(writes(fake)).toEqual(['ta'])
      expect(fake.__account.language).toBe('ta')
    },
  )

  it('an address change that has been rendered does not give the choice up either', async () => {
    const fake = await choosingTamil('none')
    fireEvent.click(screen.getByTestId('probe-query'))
    await flush()
    expect(window.location.search).toBe('?section=2')
    await bundles.arrive('ta')
    expect(lang()).toBe('ta')
    expect(select().value).toBe('ta')
    expect(writes(fake)).toEqual(['ta'])
  })

  it('a save already on its way when the area is left still completes', async () => {
    const fake = await choosingTamil('none')
    await bundles.arrive('ta')
    fireEvent.click(screen.getByTestId('probe-redirect'))
    await flush()
    expect(writes(fake)).toEqual(['ta'])
    expect(fake.__account.language).toBe('ta')
  })
})
