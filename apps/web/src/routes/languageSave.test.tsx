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

  it('sends one write at a time, so the account ends with the last choice', async () => {
    const fake = await openArea()
    const answer = heldSaves(fake)
    choose('ml')
    await bundles.arrive('ml')
    await waitFor(() => expect(writes(fake)).toEqual(['ml']))
    choose('ta')
    await bundles.arrive('ta')
    expect(writes(fake)).toEqual(['ml'])
    await answer(0, saved('ml'))
    // the older result is not announced beside the newer language
    expect(screen.queryByTestId('language-saved')).not.toBeInTheDocument()
    await waitFor(() => expect(writes(fake)).toEqual(['ml', 'ta']))
    await answer(1, saved('ta'))
    expect(await screen.findByTestId('language-saved')).toBeInTheDocument()
    expect(select().value).toBe('ta')
  })

  it('skips a waiting write that a newer one replaces', async () => {
    const fake = await openArea()
    const answer = heldSaves(fake)
    for (const code of ['ml', 'ta', 'hi']) {
      choose(code)
      await bundles.arrive(code)
    }
    await answer(0, saved('ml'))
    await answer(1, saved('hi'))
    expect(writes(fake)).toEqual(['ml', 'hi'])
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

  it('a waiting write is never sent once another session has begun', async () => {
    const fake = await openArea()
    const answer = heldSaves(fake)
    choose('ml')
    await bundles.arrive('ml')
    choose('ta')
    await bundles.arrive('ta')
    await act(async () => fake.__emit('SIGNED_OUT', null))
    await answer(0, saved('ml'))
    expect(writes(fake)).toEqual(['ml'])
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
