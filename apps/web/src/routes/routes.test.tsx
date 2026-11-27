import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import '../i18n'
import App from '../App'
import { AuthProvider } from '../auth/AuthContext'
import { asClient, fakeClient, type FakeClient } from '../test/fakes'
import { DUPLICATE_EMAIL_ERROR, GENERIC_AUTH_ERROR } from '../lib/auth'
import { DUPLICATE_NICKNAME_ERROR } from '../lib/children'
import type { ChildProfile } from '../lib/types'

const parentUser = { id: 'parent-1', email: 'parent@example.com' }

function LocationProbe() {
  const location = useLocation()
  return <span data-testid="location">{location.pathname}</span>
}

function renderAt(path: string, fake: FakeClient = fakeClient()) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider client={asClient(fake)}>
        <App />
        <LocationProbe />
      </AuthProvider>
    </MemoryRouter>,
  )
}

function profile(overrides: Partial<ChildProfile> = {}): ChildProfile {
  return {
    id: 'c1',
    parent_id: 'parent-1',
    nickname: 'Mila',
    age_range: '4-6',
    created_at: '2026-10-07T00:00:00.000Z',
    ...overrides,
  }
}

function fillCredentials(
  email = 'parent@example.com',
  password = 'correct-horse-1',
) {
  fireEvent.change(screen.getByTestId('email-input'), {
    target: { value: email },
  })
  fireEvent.change(screen.getByTestId('password-input'), {
    target: { value: password },
  })
}

describe('3.1 route guard', () => {
  it('shows sign-in for /parent when signed out', async () => {
    renderAt('/parent', fakeClient({ sessionUser: null }))
    expect(await screen.findByTestId('sign-in')).toBeInTheDocument()
    expect(screen.queryByTestId('parent-area')).not.toBeInTheDocument()
  })

  it('shows the parent area for /parent when signed in', async () => {
    renderAt('/parent', fakeClient({ sessionUser: parentUser }))
    expect(await screen.findByTestId('parent-area')).toBeInTheDocument()
  })

  it('returns to the intended path after signing in', async () => {
    renderAt('/parent', fakeClient({ sessionUser: null }))
    await screen.findByTestId('sign-in')
    fillCredentials()
    fireEvent.click(screen.getByTestId('auth-submit'))
    expect(await screen.findByTestId('parent-area')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/parent')
  })
})

describe('3.2 sign-in and sign-up', () => {
  it('wrong password shows the generic message', async () => {
    const fake = fakeClient({ sessionUser: null })
    fake.auth.signInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'Invalid login credentials' },
    })
    renderAt('/parent', fake)
    await screen.findByTestId('sign-in')
    fillCredentials()
    fireEvent.click(screen.getByTestId('auth-submit'))
    expect(await screen.findByTestId('auth-error')).toHaveTextContent(
      GENERIC_AUTH_ERROR,
    )
  })

  it('unknown email shows the identical generic message', async () => {
    const fake = fakeClient({ sessionUser: null })
    fake.auth.signInWithPassword.mockResolvedValueOnce({
      data: { user: null },
      error: { message: 'User not found' },
    })
    renderAt('/parent', fake)
    await screen.findByTestId('sign-in')
    fillCredentials()
    fireEvent.click(screen.getByTestId('auth-submit'))
    expect(await screen.findByTestId('auth-error')).toHaveTextContent(
      GENERIC_AUTH_ERROR,
    )
  })

  it('weak password on sign-up shows the policy error without a network call', async () => {
    const fake = fakeClient({ sessionUser: null })
    renderAt('/parent', fake)
    await screen.findByTestId('sign-in')
    fireEvent.click(screen.getByTestId('auth-switch'))
    fillCredentials('parent@example.com', 'short')
    fireEvent.click(screen.getByTestId('auth-submit'))
    expect(await screen.findByTestId('auth-error')).toHaveTextContent(
      'Password must be at least 8 characters.',
    )
    expect(fake.auth.signUp).not.toHaveBeenCalled()
  })

  it('duplicate email sign-up shows the duplicate account error', async () => {
    const fake = fakeClient({ sessionUser: null })
    fake.auth.signUp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { message: 'User already registered' },
    })
    renderAt('/parent', fake)
    await screen.findByTestId('sign-in')
    fireEvent.click(screen.getByTestId('auth-switch'))
    fillCredentials()
    fireEvent.click(screen.getByTestId('auth-submit'))
    expect(await screen.findByTestId('auth-error')).toHaveTextContent(
      DUPLICATE_EMAIL_ERROR,
    )
  })

  it('states the 8-character password rule on the form', async () => {
    renderAt('/parent', fakeClient({ sessionUser: null }))
    await screen.findByTestId('sign-in')
    expect(
      screen.getByText('Password must be at least 8 characters.'),
    ).toBeInTheDocument()
  })
})

describe('3.3 profile management', () => {
  it('creates a profile and shows it in the list', async () => {
    const fake = fakeClient({
      sessionUser: parentUser,
      children: [profile()],
    })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')
    expect(await screen.findByTestId('profile-list')).toBeInTheDocument()
    // The list element is there before the profiles are: wait for the name.
    expect(await screen.findByText(/Mila/)).toBeInTheDocument()

    fireEvent.change(screen.getByTestId('nickname-input'), {
      target: { value: 'Tara' },
    })
    fireEvent.click(screen.getByTestId('age-7-9'))
    fireEvent.click(screen.getByTestId('create-profile'))

    expect(await screen.findByText(/Tara/)).toBeInTheDocument()
    expect(fake.__calls.inserts).toEqual([
      { parent_id: 'parent-1', nickname: 'Tara', age_range: '7-9' },
    ])
  })

  it('duplicate nickname (case-insensitive) shows an inline error and creates once', async () => {
    const fake = fakeClient({
      sessionUser: parentUser,
      children: [profile()],
    })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')

    fireEvent.change(screen.getByTestId('nickname-input'), {
      target: { value: 'mila' },
    })
    fireEvent.click(screen.getByTestId('create-profile'))

    expect(await screen.findByTestId('profile-error')).toHaveTextContent(
      DUPLICATE_NICKNAME_ERROR,
    )
    expect(fake.__calls.inserts).toHaveLength(1)
    expect(screen.getByText(/Mila/)).toBeInTheDocument()
  })

  it('cancelling the delete dialog keeps the profile', async () => {
    const fake = fakeClient({
      sessionUser: parentUser,
      children: [profile()],
    })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')

    fireEvent.click(await screen.findByTestId('delete-profile'))
    expect(screen.getByTestId('delete-confirm')).toBeInTheDocument()
    fireEvent.click(screen.getByTestId('cancel-delete'))

    expect(screen.queryByTestId('delete-confirm')).not.toBeInTheDocument()
    expect(screen.getByText(/Mila/)).toBeInTheDocument()
    expect(fake.__calls.deletes).toHaveLength(0)
  })

  it('confirming the delete dialog removes the profile', async () => {
    const fake = fakeClient({
      sessionUser: parentUser,
      children: [profile()],
    })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')

    fireEvent.click(await screen.findByTestId('delete-profile'))
    fireEvent.click(screen.getByTestId('confirm-delete'))

    expect(await screen.findByTestId('profiles-empty')).toBeInTheDocument()
    expect(screen.queryByText(/Mila/)).not.toBeInTheDocument()
    expect(fake.__calls.deletes).toEqual([{ id: 'c1' }])
  })

  it('empty nickname is rejected before any network call', async () => {
    const fake = fakeClient({ sessionUser: parentUser, children: [] })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')

    fireEvent.click(screen.getByTestId('create-profile'))

    expect(await screen.findByTestId('profile-error')).toHaveTextContent(
      'Nickname is required.',
    )
    expect(fake.__calls.inserts).toHaveLength(0)
  })
})

describe('3.4 language setting', () => {
  it('persists the selected language to the mocked client', async () => {
    const fake = fakeClient({ sessionUser: parentUser, children: [] })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')

    fireEvent.change(screen.getByTestId('language-select'), {
      target: { value: 'en' },
    })

    await waitFor(() =>
      expect(fake.__calls.updates).toContainEqual({ language: 'en' }),
    )
  })
})

describe('3.4b language setting offers every supported language', () => {
  it('lists all nine languages and saves a non-English choice', async () => {
    const fake = fakeClient({ sessionUser: parentUser, children: [] })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')
    const select = screen.getByTestId('language-select') as HTMLSelectElement
    expect([...select.options].map((o) => o.value).sort()).toEqual(
      ['ar', 'en', 'es', 'fr', 'hi', 'ja', 'ml', 'ta', 'zh'].sort(),
    )
    fireEvent.change(select, { target: { value: 'ta' } })
    await waitFor(() =>
      expect(fake.__calls.updates).toContainEqual({ language: 'ta' }),
    )
  })
})

describe('3.5 account deletion', () => {
  it('keeps the session when the type-to-confirm step is abandoned', async () => {
    const fake = fakeClient({ sessionUser: parentUser, children: [] })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')

    const button = screen.getByTestId('delete-account')
    expect(button).toBeDisabled()

    fireEvent.change(screen.getByTestId('delete-account-input'), {
      target: { value: 'DELETE' },
    })
    expect(button).toBeEnabled()
    fireEvent.click(screen.getByTestId('cancel-account-delete'))

    expect(screen.getByTestId('delete-account-input')).toHaveDisplayValue('')
    expect(fake.functions.invoke).not.toHaveBeenCalled()
    expect(screen.getByTestId('parent-area')).toBeInTheDocument()
  })

  it('confirming invokes delete-account once and lands signed out', async () => {
    const fake = fakeClient({ sessionUser: parentUser, children: [] })
    renderAt('/parent', fake)
    await screen.findByTestId('parent-area')

    fireEvent.change(screen.getByTestId('delete-account-input'), {
      target: { value: 'DELETE' },
    })
    fireEvent.click(screen.getByTestId('delete-account'))

    expect(await screen.findByTestId('sign-in')).toBeInTheDocument()
    expect(screen.queryByTestId('parent-area')).not.toBeInTheDocument()
    expect(fake.functions.invoke).toHaveBeenCalledTimes(1)
    expect(fake.functions.invoke).toHaveBeenCalledWith('delete-account')
    expect(screen.getByTestId('location')).toHaveTextContent('/parent')
  })
})

// 3.6 (profile picker at '/') was superseded by WONDERIVA home (decision D-007); ChildHome.test.tsx still covers the legacy component.
