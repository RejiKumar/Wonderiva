import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import '../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import { AppStateProvider } from '../state/AppState'
import { DataProvider } from '../state/DataContext'
import { resetLanguage } from '../test/bundles'
import { asClient, fakeClient } from '../test/fakes'
import { dataValue, item } from '../test/fakeRepo'
import InterfaceLanguageSelect from './InterfaceLanguageSelect'

// A11Y-1 / WCAG 3.2.2: a key that moves the header selector never changes the page by itself. jsdom has no native
// keyboard behaviour, so each test makes the events a browser makes; real browsers are in a11y-keyboard.spec.

const selector = () => screen.getByTestId('ui-language') as HTMLSelectElement
const apply = () => screen.queryByTestId('ui-language-apply')

/** A key that moves a closed select: the key, then at once the change it causes. */
function keyMoves(key: string, value: string, init: object = {}) {
  fireEvent.keyDown(selector(), { key, ...init })
  fireEvent.change(selector(), { target: { value } })
}

describe('the header language selector', () => {
  const chosen = vi.fn()
  beforeEach(async () => {
    await resetLanguage()
    chosen.mockClear()
    render(
      <>
        <InterfaceLanguageSelect onChoose={chosen} />
        <button type="button">elsewhere</button>
      </>,
    )
  })
  afterEach(() => vi.useRealTimers())

  it('offers a language the browser moved to without a change event (WebKit after Escape)', () => {
    keyMoves('ArrowDown', 'ta')
    fireEvent.keyDown(selector(), { key: 'Escape' })
    fireEvent.keyDown(selector(), { key: 'ArrowDown' })
    selector().value = 'ta'
    fireEvent.keyUp(selector(), { key: 'ArrowDown' })
    expect(apply()).toHaveTextContent('Change language')
    expect(chosen).not.toHaveBeenCalled()
  })

  it.each([
    'ArrowDown',
    'ArrowUp',
    'ArrowLeft',
    'ArrowRight',
    'Home',
    'End',
    'PageUp',
    'PageDown',
    'f',
    'த',
    'Process',
  ])('holds a choice moved to with %s', (key) => {
    keyMoves(key, 'ta')
    expect(chosen).not.toHaveBeenCalled()
    expect(selector().value).toBe('ta')
    expect(apply()).toHaveTextContent('Change language')
  })

  it('holds a typed choice whose change follows the second key event', () => {
    vi.useFakeTimers()
    fireEvent.keyDown(selector(), { key: 'f', code: 'KeyF' })
    // the browser does something else before the character arrives
    act(() => void vi.runAllTimers())
    fireEvent.keyPress(selector(), { key: 'f', charCode: 102 })
    fireEvent.change(selector(), { target: { value: 'fr' } })
    expect(chosen).not.toHaveBeenCalled()
    expect(selector().value).toBe('fr')
  })

  it('applies the held choice on Enter, and Enter does nothing more', () => {
    keyMoves('ArrowDown', 'ta')
    const notCancelled = fireEvent.keyDown(selector(), { key: 'Enter' })
    expect(notCancelled).toBe(false)
    expect(chosen.mock.calls).toEqual([['ta']])
    expect(apply()).toBeNull()
  })

  it('applies the held choice with the button, keeping focus on the selector', () => {
    selector().focus()
    keyMoves('ArrowDown', 'ta')
    fireEvent.click(apply()!)
    expect(chosen.mock.calls).toEqual([['ta']])
    expect(selector()).toHaveFocus()
    expect(apply()).toBeNull()
  })

  it('does not let a press on the button take focus from the selector', () => {
    keyMoves('ArrowDown', 'ta')
    expect(fireEvent.mouseDown(apply()!)).toBe(false)
  })

  it('drops the held choice on Escape', () => {
    keyMoves('ArrowDown', 'ta')
    fireEvent.keyDown(selector(), { key: 'Escape' })
    expect(selector().value).toBe('en')
    expect(apply()).toBeNull()
    expect(chosen).not.toHaveBeenCalled()
  })

  it('drops the held choice when the keyboard leaves', () => {
    selector().focus()
    keyMoves('ArrowDown', 'ta')
    act(() => screen.getByRole('button', { name: 'elsewhere' }).focus())
    expect(selector().value).toBe('en')
    expect(apply()).toBeNull()
    expect(chosen).not.toHaveBeenCalled()
  })

  it('keeps it while focus is on the button', () => {
    selector().focus()
    keyMoves('ArrowDown', 'ta')
    act(() => apply()!.focus())
    expect(selector().value).toBe('ta')
    expect(apply()).toHaveFocus()
  })

  it('keeps it when only the window loses focus', () => {
    selector().focus()
    keyMoves('ArrowDown', 'ta')
    // a window blur reports the element's blur while it stays the active element
    fireEvent.blur(selector())
    expect(selector().value).toBe('ta')
  })

  it('offers nothing once the keyboard is back on the language in use', () => {
    keyMoves('ArrowDown', 'ta')
    keyMoves('ArrowUp', 'en')
    expect(apply()).toBeNull()
    expect(chosen).not.toHaveBeenCalled()
  })

  it('applies a value set without a key at once (pointer, touch, assistive technology)', () => {
    fireEvent.change(selector(), { target: { value: 'ta' } })
    expect(chosen.mock.calls).toEqual([['ta']])
    expect(apply()).toBeNull()
  })

  it.each([
    ['Enter', {}],
    [' ', {}],
    ['F4', {}],
    ['ArrowDown', { altKey: true }],
  ])('applies a pick made after %j opened the list', (key, init) => {
    keyMoves(key, 'ta', init)
    expect(chosen.mock.calls).toEqual([['ta']])
  })

  // The browser may run what comes next before the timer that forgets the key: these must not depend on it.
  it('applies a value set after the key was released, however soon', () => {
    vi.useFakeTimers()
    keyMoves('ArrowDown', 'ta')
    fireEvent.keyUp(selector(), { key: 'ArrowDown' })
    fireEvent.change(selector(), { target: { value: 'ar' } })
    expect(chosen.mock.calls).toEqual([['ar']])
    expect(apply()).toBeNull()
  })

  it('applies a pick made by pointer after a key, however soon', () => {
    vi.useFakeTimers()
    keyMoves('ArrowDown', 'ta')
    fireEvent.pointerDown(selector())
    fireEvent.change(selector(), { target: { value: 'ar' } })
    expect(chosen.mock.calls).toEqual([['ar']])
    expect(apply()).toBeNull()
  })

  it('applies a pick from a list that an arrow key opened (macOS)', () => {
    vi.useFakeTimers()
    fireEvent.keyDown(selector(), { key: 'ArrowDown' })
    // the list is open; the pick comes later, with no further key reaching the page
    act(() => void vi.runAllTimers())
    fireEvent.change(selector(), { target: { value: 'ta' } })
    expect(chosen.mock.calls).toEqual([['ta']])
  })
})

describe('the header language selector on a page', () => {
  function Probe() {
    return <span data-testid="location">{useLocation().pathname}</span>
  }

  beforeEach(resetLanguage)

  it('changes the address and moves focus only when the choice is applied', async () => {
    render(
      <MemoryRouter initialEntries={['/en/parents']}>
        <AuthProvider client={asClient(fakeClient({ sessionUser: null }))}>
          <AppStateProvider>
            <DataProvider value={dataValue([item({ slug: 'one' })])}>
              <App />
              <Probe />
            </DataProvider>
          </AppStateProvider>
        </AuthProvider>
      </MemoryRouter>,
    )
    selector().focus()
    keyMoves('ArrowDown', 'ta')
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/en\/parents$/)
    expect(selector()).toHaveFocus()
    expect(document.documentElement.lang).toBe('en')

    fireEvent.keyDown(selector(), { key: 'Enter' })
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/ta\/parents$/)
    await waitFor(() => expect(document.documentElement.lang).toBe('ta'))
    expect(screen.getByRole('main')).toHaveFocus()
    expect(selector().value).toBe('ta')
  })
})
