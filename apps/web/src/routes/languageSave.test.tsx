import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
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
import ml from '../i18n/locales/ml/common.json'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { holdBundles, readRealBundles, resetLanguage } from '../test/bundles'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'
import { dataValue } from '../test/fakeRepo'

// I18N-9 A-7, A-8 and ACC-4 (D2, D4): what is saved is what was shown, one write at a time.
const PARENT = { id: 'parent-1', email: 'parent@example.com' }
let bundles: ReturnType<typeof holdBundles>

function Probe() {
  const navigate = useNavigate()
  return (
    <button onClick={() => navigate('/ta/parents')}>probe-child-area</button>
  )
}

async function openArea(path = '/parent') {
  const fake = fakeClient({ sessionUser: PARENT })
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={asClient(fake)}>
        <AppStateProvider>
          <DataProvider value={dataValue([])}>
            <App />
            <Probe />
          </DataProvider>
        </AppStateProvider>
      </AuthProvider>
    </MemoryRouter>,
  )
  if (path === '/parent') await screen.findByTestId('language-select')
  return fake
}

const select = () => screen.getByTestId('language-select') as HTMLSelectElement
const choose = (code: string) =>
  fireEvent.change(select(), { target: { value: code } })
const writes = (fake: FakeClient) => fake.__calls.updates.map((u) => u.language)
const saved = (language: string) => ({
  data: [{ id: PARENT.id, language }],
  error: null,
})
const refused = { data: [], error: null }

/** Writes on their way to the database: the test decides when each one is applied there and answered. */
function heldWrites(fake: FakeClient) {
  const waiting: Array<() => void> = []
  fake.__answerParents(
    (write) =>
      new Promise((resolve) => waiting.push(() => resolve(write.apply()))),
  )
  const sent = (index: number) =>
    waitFor(() => expect(waiting.length).toBeGreaterThan(index))
  return {
    sent,
    async apply(index: number) {
      await sent(index)
      await act(async () => {
        waiting[index]!()
        await new Promise((done) => setTimeout(done, 0))
      })
    },
  }
}

/** Holds the version lookup that every save makes before it writes. */
function heldVersions(fake: FakeClient) {
  const waiting: Array<() => void> = []
  fake.__answerParentsVersion(
    () =>
      new Promise((resolve) =>
        waiting.push(() =>
          resolve({
            data: [{ id: PARENT.id, language_selected_at: null }],
            error: null,
          }),
        ),
      ),
  )
  return {
    /** Answers the lookups, once exactly `count` have been asked. */
    async answer(count: number) {
      await waitFor(() => expect(waiting.length).toBe(count))
      await act(async () => {
        for (const go of waiting) go()
        await new Promise((done) => setTimeout(done, 0))
      })
    },
  }
}

function heldSaves(fake: FakeClient) {
  const waiting: Array<(value: unknown) => void> = []
  fake.__answerParents(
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

beforeAll(readRealBundles)
beforeEach(async () => {
  await resetLanguage()
  bundles = holdBundles()
})
afterEach(async () => {
  await bundles.drain()
  vi.restoreAllMocks()
})

describe('save only what has been shown (A-8, D2)', () => {
  it('writes nothing while the language is downloading, then saves it', async () => {
    const fake = await openArea()
    const answer = heldSaves(fake)
    choose('ml')
    expect(select().value).toBe('ml')
    expect(select()).toHaveAttribute('aria-busy', 'true')
    expect(writes(fake)).toEqual([])
    await bundles.arrive('ml')
    await waitFor(() => expect(writes(fake)).toEqual(['ml']))
    expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
    await answer(0, saved('ml'))
    expect(await screen.findByTestId('language-saved')).toHaveTextContent(
      ml.parentArea.languageSaved,
    )
  })

  it('never saves a language that failed to load, and Try again saves it once shown', async () => {
    const fake = await openArea()
    choose('ml')
    await bundles.fail('ml')
    expect(writes(fake)).toEqual([])
    expect(select().value).toBe('en')
    expect(screen.getByTestId('language-load-error')).toBeInTheDocument()
    expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTestId('language-retry'))
    await bundles.arrive('ml')
    expect(await screen.findByTestId('language-saved')).toBeInTheDocument()
    expect(writes(fake)).toEqual(['ml'])
    expect(select().value).toBe('ml')
  })

  it('never saves a choice that was replaced before it appeared', async () => {
    const fake = await openArea()
    choose('ml')
    choose('ta')
    await bundles.arrive('ta')
    await bundles.arrive('ml')
    await screen.findByTestId('language-saved')
    expect(writes(fake)).toEqual(['ta'])
    expect(select().value).toBe('ta')
    expect(document.documentElement.lang).toBe('ta')
  })

  // F1: an earlier write may never be answered, so a later one does not wait for it. The database decides the
  // order: a write is applied only over the version it names.
  it.each(['older first', 'newer first'])(
    'sends a later choice at once, and the account ends with it, applied %s',
    async (order) => {
      const fake = await openArea()
      const database = heldWrites(fake)
      choose('ml')
      await bundles.arrive('ml')
      await database.sent(0)
      choose('ta')
      await bundles.arrive('ta')
      await database.sent(1)
      expect(writes(fake)).toEqual(['ml', 'ta'])
      expect(screen.getByTestId('language-saving')).toBeInTheDocument()
      if (order === 'older first') {
        await database.apply(0)
        // the older result is not announced beside the newer language
        expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
        expect(screen.getByTestId('language-saving')).toBeInTheDocument()
        await database.apply(1) // refused: the version it names is gone
        expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
        await database.apply(2) // the same choice, naming the new version
        expect(writes(fake)).toEqual(['ml', 'ta', 'ta'])
      } else {
        await database.apply(1)
        expect(screen.getByTestId('language-saved')).toBeInTheDocument()
        await database.apply(0) // arrives last: refused, and not sent again
        expect(writes(fake)).toEqual(['ml', 'ta'])
      }
      expect(fake.__account.language).toBe('ta')
      expect(screen.getByTestId('language-saved')).toBeInTheDocument()
      expect(screen.queryByTestId('language-saving')).not.toBeInTheDocument()
      expect(screen.queryByTestId('language-error')).not.toBeInTheDocument()
      expect(select().value).toBe('ta')
      expect(document.documentElement.lang).toBe('ta')
      expect(window.localStorage.getItem('wonderiva.uiLang')).toBe('"ta"')
    },
  )

  it('saves a later choice when earlier writes are never answered', async () => {
    const fake = await openArea()
    const database = heldWrites(fake)
    for (const code of ['ml', 'ta', 'hi']) {
      choose(code)
      await bundles.arrive(code)
    }
    await database.sent(2)
    await database.apply(2)
    expect(await screen.findByTestId('language-saved')).toBeInTheDocument()
    expect(screen.queryByTestId('language-saving')).not.toBeInTheDocument()
    expect(fake.__account.language).toBe('hi')
    expect(window.localStorage.getItem('wonderiva.uiLang')).toBe('"hi"')
    // the unanswered writes hold nothing back: another choice is saved too
    choose('es')
    await bundles.arrive('es')
    await database.apply(3)
    expect(fake.__account.language).toBe('es')
    expect(screen.getByTestId('language-saved')).toBeInTheDocument()
  })

  it('never sends a write that a newer one has already replaced', async () => {
    const fake = await openArea()
    const looking = heldVersions(fake)
    for (const code of ['ml', 'ta', 'hi']) {
      choose(code)
      await bundles.arrive(code)
    }
    await looking.answer(3)
    await waitFor(() => expect(fake.__account.language).toBe('hi'))
    expect(writes(fake)).toEqual(['hi'])
  })

  it('records an earlier write that succeeds when the latest is then refused', async () => {
    const fake = await openArea()
    const answer = heldSaves(fake)
    choose('ml')
    await bundles.arrive('ml')
    choose('ta')
    await bundles.arrive('ta')
    await answer(1, refused)
    expect(screen.getByTestId('language-error')).toBeInTheDocument()
    await answer(0, saved('ml'))
    await bundles.drain()
    await waitFor(() => expect(select().value).toBe('ml'))
    expect(screen.getByTestId('language-error')).toBeInTheDocument()
    expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
    expect(window.localStorage.getItem('wonderiva.uiLang')).toBe('"ml"')
  })

  it('ignores an earlier success that is answered after a newer one', async () => {
    const fake = await openArea()
    const answer = heldSaves(fake)
    choose('ml')
    await bundles.arrive('ml')
    choose('ta')
    await bundles.arrive('ta')
    await answer(1, saved('ta'))
    await answer(0, saved('ml'))
    expect(select().value).toBe('ta')
    expect(document.documentElement.lang).toBe('ta')
    expect(screen.getByTestId('language-saved')).toBeInTheDocument()
    expect(window.localStorage.getItem('wonderiva.uiLang')).toBe('"ta"')
  })

  it('withdraws "saved" when another language is then shown', async () => {
    await openArea()
    choose('ml')
    await bundles.arrive('ml')
    await screen.findByTestId('language-saved')
    choose('ta')
    expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
  })
})

describe('a failed save overtaken by a choice that also fails (A-8)', () => {
  it.each(['save first', 'download first'])(
    'settles on the account’s language when the %s answers',
    async (order) => {
      const fake = await openArea()
      const answer = heldSaves(fake)
      choose('ml')
      await bundles.arrive('ml')
      await waitFor(() => expect(writes(fake)).toEqual(['ml']))
      choose('ta')
      if (order === 'save first') {
        await answer(0, refused)
        await bundles.fail('ta')
      } else {
        await bundles.fail('ta')
        await answer(0, refused)
      }
      // the account still holds what was there before: so do the screen and the selector
      await waitFor(() => expect(document.documentElement.lang).toBe('en'))
      expect(select().value).toBe('en')
      expect(screen.getByTestId('language-error')).toBeInTheDocument()
      expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
      expect(writes(fake)).toEqual(['ml'])
    },
  )
})

describe('leaving, signing out and the child area (A-7, D4)', () => {
  it('a save that fails after the area was left does not change the language', async () => {
    const fake = await openArea()
    const answer = heldSaves(fake)
    choose('ml')
    await bundles.arrive('ml')
    fireEvent.click(screen.getByText('probe-child-area'))
    await bundles.arrive('ta')
    await answer(0, refused)
    expect(document.documentElement.lang).toBe('ta')
  })

  it('a choice left before it appeared is not saved', async () => {
    const fake = await openArea()
    choose('ml')
    fireEvent.click(screen.getByText('probe-child-area'))
    await bundles.arrive('ta')
    await bundles.arrive('ml')
    expect(writes(fake)).toEqual([])
    expect(document.documentElement.lang).toBe('ta')
  })

  it('a write not yet sent is never sent once another session has begun', async () => {
    const fake = await openArea()
    const looking = heldVersions(fake)
    choose('ml')
    await bundles.arrive('ml')
    choose('ta')
    await bundles.arrive('ta')
    await act(async () => fake.__emit('SIGNED_OUT', null))
    await looking.answer(2)
    expect(writes(fake)).toEqual([])
    expect(fake.__account.language).toBe('en')
  })

  it('the child-area selector never writes the account preference', async () => {
    const fake = await openArea('/en/parents')
    fireEvent.change(await screen.findByTestId('ui-language'), {
      target: { value: 'ml' },
    })
    await bundles.arrive('ml')
    expect(document.documentElement.lang).toBe('ml')
    expect(writes(fake)).toEqual([])
  })
})
