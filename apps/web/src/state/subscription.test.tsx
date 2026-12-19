import { act, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SubscriptionPanel from '../components/SubscriptionPanel'
import i18n from '../i18n'
import {
  cancelAtPeriodEnd,
  clearSubscription,
  readSubscription,
  resumeSubscription,
  startTestSubscription,
  useAccess,
} from './subscription'

// SUB-2..SUB-5: the device's subscription. Test billing only; takes no money.
const KEY = 'wonderiva.subscription'

beforeEach(() => {
  window.localStorage.clear()
  vi.stubEnv('VITE_BILLING', 'test')
})
afterEach(() => {
  clearSubscription()
  vi.unstubAllEnvs()
  vi.useRealTimers()
})

describe('device subscription store', () => {
  it('refuses to start anything while billing is off, and stores nothing', () => {
    vi.stubEnv('VITE_BILLING', '')
    expect(startTestSubscription('plus_monthly')).toBe(false)
    expect(window.localStorage.getItem(KEY)).toBeNull()
    expect(readSubscription()).toBeNull()
  })

  it('starts a monthly test subscription that ends one month later', () => {
    const now = new Date('2026-12-19T10:00:00Z')
    expect(startTestSubscription('plus_monthly', now)).toBe(true)
    const s = readSubscription()
    expect(s).toMatchObject({
      plan: 'plus_monthly',
      status: 'active',
      cancelAtPeriodEnd: false,
      provider: 'test',
    })
    expect(s?.currentPeriodEnd).toBe('2027-01-19T10:00:00.000Z')
  })

  it('keeps no name, email or payment detail', () => {
    startTestSubscription('plus_yearly')
    expect(Object.keys(readSubscription() ?? {}).sort()).toEqual([
      'cancelAtPeriodEnd',
      'currentPeriodEnd',
      'plan',
      'provider',
      'status',
    ])
  })

  it('cancels at the period end, resumes, and clears', () => {
    startTestSubscription('plus_yearly')
    cancelAtPeriodEnd()
    expect(readSubscription()?.cancelAtPeriodEnd).toBe(true)
    resumeSubscription()
    expect(readSubscription()?.cancelAtPeriodEnd).toBe(false)
    clearSubscription()
    expect(readSubscription()).toBeNull()
  })

  it('does nothing when there is nothing to cancel', () => {
    cancelAtPeriodEnd()
    resumeSubscription()
    expect(readSubscription()).toBeNull()
  })

  it.each([
    'not json',
    '{"plan":"gold","status":"active"}',
    '{"plan":"plus_monthly","status":"active","currentPeriodEnd":1,"cancelAtPeriodEnd":false,"provider":"test"}',
    '{"plan":"plus_monthly","status":"active","currentPeriodEnd":"2030-01-01T00:00:00Z","cancelAtPeriodEnd":false,"provider":"paypal"}',
    'null',
  ])('ignores a stored record that is not valid: %s', (raw) => {
    window.localStorage.setItem(KEY, raw)
    expect(readSubscription()).toBeNull()
  })

  it('returns the same object until the record changes', () => {
    startTestSubscription('plus_monthly')
    expect(readSubscription()).toBe(readSubscription())
  })
})

describe('useAccess', () => {
  const premium = { access: 'premium' as const }
  const free = { access: 'free' as const }

  it('locks premium items for a device with no subscription', () => {
    const { result } = renderHook(() => useAccess())
    expect(result.current.mode).toBe('test')
    expect(result.current.locked(premium)).toBe(true)
    expect(result.current.locked(free)).toBe(false)
  })

  it('never locks anything while billing is off', () => {
    vi.stubEnv('VITE_BILLING', 'off')
    const { result } = renderHook(() => useAccess())
    expect(result.current.locked(premium)).toBe(false)
  })

  it('opens premium items as soon as a subscription starts, and shuts them when it is cleared', () => {
    const { result } = renderHook(() => useAccess())
    act(() => void startTestSubscription('plus_monthly'))
    expect(result.current.locked(premium)).toBe(false)
    expect(result.current.entitlement.state).toBe('active')
    act(() => clearSubscription())
    expect(result.current.locked(premium)).toBe(true)
  })

  it('keeps items open after cancelling, until the period ends', () => {
    const { result } = renderHook(() => useAccess())
    act(() => void startTestSubscription('plus_monthly'))
    act(() => cancelAtPeriodEnd())
    expect(result.current.entitlement.state).toBe('canceling')
    expect(result.current.locked(premium)).toBe(false)
  })

  it('shuts the items again at the end of the period without a reload', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] })
    vi.setSystemTime(new Date('2026-12-19T10:00:00Z'))
    const { result } = renderHook(() => useAccess())
    act(() => void startTestSubscription('plus_monthly'))
    expect(result.current.locked(premium)).toBe(false)
    act(() => {
      vi.setSystemTime(new Date('2027-01-19T10:00:01Z'))
      vi.advanceTimersByTime(31 * 24 * 3600 * 1000)
    })
    expect(result.current.entitlement.state).toBe('expired')
    expect(result.current.locked(premium)).toBe(true)
  })

  it('treats a stored record that has already ended as expired', () => {
    window.localStorage.setItem(
      KEY,
      JSON.stringify({
        plan: 'plus_monthly',
        status: 'active',
        currentPeriodEnd: '2020-01-01T00:00:00.000Z',
        cancelAtPeriodEnd: false,
        provider: 'test',
      }),
    )
    const { result } = renderHook(() => useAccess())
    expect(result.current.entitlement.state).toBe('expired')
    expect(result.current.locked(premium)).toBe(true)
  })
})

describe('SubscriptionPanel', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('renders nothing when billing is off', () => {
    vi.stubEnv('VITE_BILLING', '')
    const { container } = render(<SubscriptionPanel />)
    expect(container).toBeEmptyDOMElement()
  })

  it('says it is a test, offers both plans, and starts one', () => {
    render(<SubscriptionPanel />)
    expect(screen.getByTestId('test-billing')).toBeInTheDocument()
    expect(screen.getByTestId('plus-status')).toHaveAttribute(
      'data-state',
      'none',
    )
    expect(screen.getByTestId('plan-plus_monthly')).toBeInTheDocument()
    expect(screen.getByTestId('plan-plus_yearly')).toBeInTheDocument()
    act(() => screen.getByTestId('start-plus_yearly').click())
    expect(screen.getByTestId('plus-status')).toHaveAttribute(
      'data-state',
      'active',
    )
    expect(screen.queryByTestId('plan-plus_monthly')).not.toBeInTheDocument()
    expect(screen.getByTestId('plus-cancel')).toBeInTheDocument()
  })

  it('walks active → canceling → active, then expired offers the plans again', () => {
    render(<SubscriptionPanel />)
    act(() => screen.getByTestId('start-plus_monthly').click())
    act(() => screen.getByTestId('plus-cancel').click())
    expect(screen.getByTestId('plus-status')).toHaveAttribute(
      'data-state',
      'canceling',
    )
    act(() => screen.getByTestId('plus-resume').click())
    expect(screen.getByTestId('plus-status')).toHaveAttribute(
      'data-state',
      'active',
    )
    act(() => {
      window.localStorage.setItem(
        KEY,
        JSON.stringify({
          plan: 'plus_monthly',
          status: 'expired',
          currentPeriodEnd: '2020-01-01T00:00:00.000Z',
          cancelAtPeriodEnd: false,
          provider: 'test',
        }),
      )
      window.dispatchEvent(new Event('wonder-subscription'))
    })
    expect(screen.getByTestId('plus-status')).toHaveAttribute(
      'data-state',
      'expired',
    )
    expect(screen.getByTestId('plan-plus_monthly')).toBeInTheDocument()
  })
})
