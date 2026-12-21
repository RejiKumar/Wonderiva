import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { SupabaseClient } from '@supabase/supabase-js'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import SubscriptionPanel from '../components/SubscriptionPanel'
import i18n from '../i18n'
import { clearSubscription, readSubscription } from '../state/subscription'
import { billingMode, isLocked } from './billing'
import {
  openPortal,
  startCheckout,
  stripeAddress,
  syncSubscription,
} from './stripeBilling'

// SUB-8..SUB-12 (D-082), the app's side: it asks the billing function for an address, follows only Stripe's own, and
// reads the grown-up's row back. Stand-in clients; nothing here reaches Stripe or a project.
const supabase = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('./supabase', () => ({
  getSupabase: () => {
    if (!supabase.client) throw new Error('no project')
    return supabase.client
  },
}))

interface Row {
  plan: string
  status: string
  current_period_end: string
  cancel_at_period_end: boolean
}
function fake(opts: {
  invoke?: { data?: unknown; error?: unknown } | 'throw'
  row?: Row | null
  readError?: boolean
}) {
  const invoked: Array<{ name: string; body: unknown }> = []
  const client = {
    functions: {
      invoke: async (name: string, init?: { body?: unknown }) => {
        invoked.push({ name, body: init?.body })
        if (opts.invoke === 'throw') throw new Error('offline')
        return {
          data: opts.invoke?.data ?? null,
          error: opts.invoke?.error ?? null,
        }
      },
    },
    from: () => ({
      select: () => ({
        maybeSingle: async () =>
          opts.readError
            ? { data: null, error: { message: 'x' } }
            : { data: opts.row ?? null, error: null },
      }),
    }),
  }
  return { client: client as unknown as SupabaseClient, invoked }
}

const row = (over: Partial<Row> = {}): Row => ({
  plan: 'plus_yearly',
  status: 'active',
  current_period_end: '2027-12-01T00:00:00+00:00',
  cancel_at_period_end: false,
  ...over,
})

beforeEach(() => {
  window.localStorage.clear()
  supabase.client = null
})
afterEach(() => {
  clearSubscription()
  vi.unstubAllEnvs()
})

describe('the billing mode with Stripe', () => {
  it('knows stripe, and shuts premium items like test mode does', () => {
    expect(billingMode('stripe')).toBe('stripe')
    for (const v of ['Stripe', 'live', 'on', undefined, ''])
      expect(billingMode(v)).toBe('off')
    const e = { premium: false, state: 'none', until: null } as const
    expect(isLocked({ access: 'premium' }, 'stripe', e)).toBe(true)
    expect(isLocked({ access: 'free' }, 'stripe', e)).toBe(false)
    expect(isLocked({ access: 'premium' }, 'off', e)).toBe(false)
  })
})

describe('which addresses are followed', () => {
  it.each([
    ['https://checkout.stripe.com/c/pay/cs_test_1', true],
    ['https://billing.stripe.com/p/session/x', true],
    ['https://stripe.com/', true],
    ['http://checkout.stripe.com/c/pay/x', false],
    ['https://stripe.com.evil.example/', false],
    ['https://evilstripe.com/', false],
    ['https://example.com/?u=checkout.stripe.com', false],
    ['javascript:alert(1)', false],
    ['not an address', false],
    ['', false],
    [null, false],
    [{ url: 'https://checkout.stripe.com/' }, false],
  ])('%s → %s', (value, followed) => {
    expect(stripeAddress(value) !== null).toBe(followed)
  })
})

describe('asking for a page', () => {
  it('sends only the plan name to checkout, and returns Stripe’s address', async () => {
    const t = fake({
      invoke: { data: { url: 'https://checkout.stripe.com/c/pay/x' } },
    })
    expect(await startCheckout(t.client, 'plus_monthly')).toEqual({
      ok: true,
      url: 'https://checkout.stripe.com/c/pay/x',
    })
    expect(t.invoked).toEqual([
      { name: 'billing/checkout', body: { plan: 'plus_monthly' } },
    ])
  })

  it('asks the portal with nothing in the body', async () => {
    const t = fake({
      invoke: { data: { url: 'https://billing.stripe.com/p/s' } },
    })
    expect((await openPortal(t.client)).ok).toBe(true)
    expect(t.invoked[0]).toEqual({ name: 'billing/portal', body: undefined })
  })

  it.each([
    ['an error', { error: { message: 'x' } }],
    [
      'an address that is not Stripe’s',
      { data: { url: 'https://evil.example/' } },
    ],
    ['no address', { data: {} }],
    ['nothing', {}],
    ['the connection failing', 'throw' as const],
  ])('says it failed on %s', async (_, invoke) => {
    expect(await startCheckout(fake({ invoke }).client, 'plus_yearly')).toEqual(
      {
        ok: false,
      },
    )
  })
})

describe('reading the grown-up’s subscription back', () => {
  it('keeps it on the device, as Stripe’s', async () => {
    expect(await syncSubscription(fake({ row: row() }).client)).toBe('saved')
    expect(readSubscription()).toEqual({
      plan: 'plus_yearly',
      status: 'active',
      currentPeriodEnd: '2027-12-01T00:00:00.000Z',
      cancelAtPeriodEnd: false,
      provider: 'stripe',
    })
  })

  it('keeps a subscription that is ending as ending', async () => {
    await syncSubscription(
      fake({ row: row({ cancel_at_period_end: true }) }).client,
    )
    expect(readSubscription()?.cancelAtPeriodEnd).toBe(true)
  })

  it('removes a Stripe record when the account has none any more', async () => {
    await syncSubscription(fake({ row: row() }).client)
    expect(await syncSubscription(fake({ row: null }).client)).toBe('none')
    expect(readSubscription()).toBeNull()
  })

  it('leaves the device as it was when the account cannot be read', async () => {
    await syncSubscription(fake({ row: row() }).client)
    const before = readSubscription()
    expect(await syncSubscription(fake({ readError: true }).client)).toBe(
      'failed',
    )
    expect(readSubscription()).toEqual(before)
  })

  it.each([
    ['an unknown plan', { plan: 'plus_forever' }],
    ['an unknown status', { status: 'gifted' }],
    ['no end', { current_period_end: undefined as unknown as string }],
    ['an end that is not a date', { current_period_end: 'soon' }],
  ])('keeps nothing from a row with %s', async (_, bad) => {
    expect(await syncSubscription(fake({ row: row(bad) }).client)).toBe(
      'failed',
    )
    expect(readSubscription()).toBeNull()
  })

  it('does not remove a test subscription when the account has none', async () => {
    window.localStorage.setItem(
      'wonderiva.subscription',
      JSON.stringify({
        plan: 'plus_monthly',
        status: 'active',
        currentPeriodEnd: '2099-01-01T00:00:00.000Z',
        cancelAtPeriodEnd: false,
        provider: 'test',
      }),
    )
    await syncSubscription(fake({ row: null }).client)
    expect(readSubscription()?.provider).toBe('test')
  })
})

describe('the panel with Stripe billing', () => {
  beforeEach(async () => {
    vi.stubEnv('VITE_BILLING', 'stripe')
    await i18n.changeLanguage('en')
  })

  it('says nothing about test mode, and sends the grown-up to Stripe to pay', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign, search: '' })
    const t = fake({
      row: null,
      invoke: { data: { url: 'https://checkout.stripe.com/c/pay/x' } },
    })
    supabase.client = t.client
    render(<SubscriptionPanel />)
    expect(screen.queryByTestId('test-billing')).toBeNull()
    await userEvent.click(screen.getByTestId('start-plus_yearly'))
    await waitFor(() =>
      expect(assign).toHaveBeenCalledWith(
        'https://checkout.stripe.com/c/pay/x',
      ),
    )
    expect(t.invoked).toEqual([
      { name: 'billing/checkout', body: { plan: 'plus_yearly' } },
    ])
    expect(readSubscription()).toBeNull()
    vi.unstubAllGlobals()
  })

  it('says so when the payment page cannot be opened, and goes nowhere', async () => {
    const assign = vi.fn()
    vi.stubGlobal('location', { ...window.location, assign, search: '' })
    supabase.client = fake({
      row: null,
      invoke: { error: { message: 'x' } },
    }).client
    render(<SubscriptionPanel />)
    await userEvent.click(screen.getByTestId('start-plus_monthly'))
    expect(await screen.findByTestId('plus-error')).toBeVisible()
    expect(assign).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('shows what the account holds, with no test cancel button, and a way to manage it', async () => {
    supabase.client = fake({ row: row() }).client
    render(<SubscriptionPanel />)
    await waitFor(() =>
      expect(screen.getByTestId('plus-status')).toHaveAttribute(
        'data-state',
        'active',
      ),
    )
    expect(screen.getByTestId('plus-manage')).toBeVisible()
    expect(screen.queryByTestId('plus-cancel')).toBeNull()
    expect(screen.queryByTestId('plan-plus_monthly')).toBeNull()
  })

  it('does not break where there is no project to ask', async () => {
    render(<SubscriptionPanel />)
    await act(async () => {})
    expect(screen.getByTestId('plus-status')).toHaveAttribute(
      'data-state',
      'none',
    )
  })
})
