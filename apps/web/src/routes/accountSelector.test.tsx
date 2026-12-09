import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useNavigate } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import '../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { holdBundles, readRealBundles, resetLanguage } from '../test/bundles'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'
import { dataValue } from '../test/fakeRepo'

// PD-9 / A11Y-1 (WCAG 3.2.2): a key that only moves the account's language selector changes and saves nothing.
// jsdom has no native keyboard behaviour, so each test makes the events a browser makes; real browsers are in
// a11y-keyboard.spec.
const PARENT = { id: 'parent-1', email: 'parent@example.com' }
let bundles: ReturnType<typeof holdBundles>

function Probe() {
  const navigate = useNavigate()
  return (
    <>
      <button onClick={() => navigate('/en/parents')}>probe-child-area</button>
      <button type="button">elsewhere</button>
    </>
  )
}

async function openArea(options: Parameters<typeof fakeClient>[0] = {}) {
  const fake = fakeClient({ sessionUser: PARENT, ...options })
  render(
    <MemoryRouter initialEntries={['/parent']}>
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
  await screen.findByTestId('language-select')
  await waitFor(() => expect(fake.__calls.reads.length).toBe(1))
  return fake
}

const select = () => screen.getByTestId('language-select') as HTMLSelectElement
const button = () => screen.queryByTestId('language-apply')
const writes = (fake: FakeClient) => fake.__calls.updates.map((u) => u.language)
/** A key that moves a closed select: the key, then at once the change it causes. */
function keyMoves(code: string, key = 'ArrowDown') {
  fireEvent.keyDown(select(), { key })
  fireEvent.change(select(), { target: { value: code } })
}
/** Lets whatever a change started run on. */
const settle = () => act(() => new Promise<void>((done) => setTimeout(done, 0)))

beforeAll(readRealBundles)
beforeEach(async () => {
  await resetLanguage()
  localStorage.clear()
  bundles = holdBundles()
})
afterEach(async () => {
  await bundles.drain()
  bundles.spy.mockRestore()
})

describe('the account language selector', () => {
  it.each(['ArrowDown', 'ArrowUp', 'Home', 'End', 'PageDown', 'f'])(
    'holds a choice moved to with %s: nothing is downloaded or saved',
    async (key) => {
      const fake = await openArea()
      keyMoves('ta', key)
      await settle()
      expect(select().value).toBe('ta')
      expect(button()).toHaveTextContent('Change language')
      expect(bundles.pending()).toEqual([])
      expect(writes(fake)).toEqual([])
      expect(document.documentElement.lang).toBe('en')
    },
  )

  it('saves only the language confirmed with Enter, once', async () => {
    const fake = await openArea()
    keyMoves('hi')
    keyMoves('ta')
    fireEvent.keyDown(select(), { key: 'Enter' })
    await bundles.arrive('ta')
    await waitFor(() => expect(writes(fake)).toEqual(['ta']))
    expect(button()).toBeNull()
    expect(document.documentElement.lang).toBe('ta')
  })

  it('saves the held language with the button and keeps the keyboard on the selector', async () => {
    const fake = await openArea()
    select().focus()
    keyMoves('ta')
    fireEvent.mouseDown(button()!)
    fireEvent.click(button()!)
    expect(select()).toHaveFocus()
    await bundles.arrive('ta')
    await waitFor(() => expect(writes(fake)).toEqual(['ta']))
    expect(button()).toBeNull()
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(select(), { key: 'Escape' })],
    [
      'leaving the selector',
      () => {
        select().focus()
        act(() => screen.getByText('elsewhere').focus())
      },
    ],
  ])('puts the language in use back on %s', async (_name, leave) => {
    const fake = await openArea()
    select().focus()
    keyMoves('ta')
    leave()
    await settle()
    expect(select().value).toBe('en')
    expect(button()).toBeNull()
    expect(bundles.pending()).toEqual([])
    expect(writes(fake)).toEqual([])
  })

  it('offers a language the browser moved to without saying so, as WebKit does after Escape', async () => {
    const fake = await openArea()
    keyMoves('ta')
    fireEvent.keyDown(select(), { key: 'Escape' })
    fireEvent.keyDown(select(), { key: 'ArrowDown' })
    // the value moves, and no change event follows
    select().value = 'ta'
    fireEvent.keyUp(select(), { key: 'ArrowDown' })
    expect(button()).toHaveTextContent('Change language')
    expect(writes(fake)).toEqual([])
    fireEvent.keyDown(select(), { key: 'Enter' })
    await bundles.arrive('ta')
    await waitFor(() => expect(writes(fake)).toEqual(['ta']))
  })

  it('applies a pick made without a key at once', async () => {
    const fake = await openArea()
    fireEvent.pointerDown(select())
    fireEvent.change(select(), { target: { value: 'ta' } })
    await bundles.arrive('ta')
    await waitFor(() => expect(writes(fake)).toEqual(['ta']))
    expect(button()).toBeNull()
  })

  it('does not show "saved" beside a held choice, and shows it again when the choice is dropped', async () => {
    const fake = await openArea()
    fireEvent.change(select(), { target: { value: 'ta' } })
    await bundles.arrive('ta')
    await screen.findByTestId('language-saved')
    keyMoves('hi')
    expect(screen.queryByTestId('language-saved')).toBeNull()
    fireEvent.keyDown(select(), { key: 'Escape' })
    expect(screen.getByTestId('language-saved')).toBeInTheDocument()
    expect(writes(fake)).toEqual(['ta'])
  })

  it('gives a held choice up when the account area is left', async () => {
    const fake = await openArea()
    keyMoves('ta')
    fireEvent.click(screen.getByText('probe-child-area'))
    await settle()
    expect(screen.queryByTestId('language-select')).toBeNull()
    expect(bundles.pending()).toEqual([])
    expect(writes(fake)).toEqual([])
  })
})
