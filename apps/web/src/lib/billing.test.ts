import { describe, expect, it } from 'vitest'
import {
  PLANS,
  billingMode,
  entitlementOf,
  isLocked,
  periodEnd,
  planById,
  type Subscription,
} from './billing'

const NOW = Date.parse('2026-12-19T12:00:00Z')
const sub = (over: Partial<Subscription> = {}): Subscription => ({
  plan: 'plus_monthly',
  status: 'active',
  currentPeriodEnd: '2027-01-19T12:00:00Z',
  cancelAtPeriodEnd: false,
  provider: 'test',
  ...over,
})

describe('the billing mode', () => {
  it('is off unless it says test, so that a typo never switches a paywall on', () => {
    expect(billingMode('test')).toBe('test')
    for (const v of [undefined, '', 'TEST', 'on', 'true', 'live', 1, null])
      expect(billingMode(v)).toBe('off')
  })
})

describe('what a subscription gives', () => {
  it('gives nothing to someone with none', () => {
    expect(entitlementOf(null, NOW)).toEqual({
      premium: false,
      state: 'none',
      until: null,
    })
  })
  it('opens everything while it is active, until the end of the period', () => {
    const e = entitlementOf(sub(), NOW)
    expect(e.premium).toBe(true)
    expect(e.state).toBe('active')
    expect(e.until?.toISOString()).toBe('2027-01-19T12:00:00.000Z')
  })
  it('treats a trial like an active subscription', () => {
    expect(entitlementOf(sub({ status: 'trialing' }), NOW).state).toBe('active')
  })
  it('keeps everything open after cancelling, until the end of what was paid for', () => {
    for (const s of [
      sub({ cancelAtPeriodEnd: true }),
      sub({ status: 'canceled' }),
    ]) {
      const e = entitlementOf(s, NOW)
      expect(e.premium).toBe(true)
      expect(e.state).toBe('canceling')
    }
  })
  it('closes at the very moment the period ends, and not a moment before', () => {
    const end = Date.parse('2027-01-19T12:00:00Z')
    expect(entitlementOf(sub(), end - 1).premium).toBe(true)
    expect(entitlementOf(sub(), end).premium).toBe(false)
    expect(entitlementOf(sub(), end).state).toBe('expired')
    expect(entitlementOf(sub({ cancelAtPeriodEnd: true }), end).state).toBe(
      'expired',
    )
  })
  it('closes when the provider says it expired, even inside the period', () => {
    const e = entitlementOf(sub({ status: 'expired' }), NOW)
    expect(e.premium).toBe(false)
    expect(e.state).toBe('expired')
  })
  it('gives nothing for a date that cannot be read', () => {
    expect(entitlementOf(sub({ currentPeriodEnd: 'soon' }), NOW).premium).toBe(
      false,
    )
  })
})

describe('whether an item is shut', () => {
  const none = entitlementOf(null, NOW)
  const plus = entitlementOf(sub(), NOW)
  it('shuts only premium items, only with billing on, only without a subscription', () => {
    expect(isLocked({ access: 'premium' }, 'test', none)).toBe(true)
    expect(isLocked({ access: 'premium' }, 'test', plus)).toBe(false)
    expect(isLocked({ access: 'free' }, 'test', none)).toBe(false)
  })
  it('never shuts anything while billing is off', () => {
    expect(isLocked({ access: 'premium' }, 'off', none)).toBe(false)
  })
})

describe('the length of a period', () => {
  const monthly = planById('plus_monthly')!
  const yearly = planById('plus_yearly')!
  const at = (iso: string, plan = monthly) =>
    periodEnd(plan, new Date(iso)).toISOString()
  it('counts calendar months', () => {
    expect(at('2026-12-19T12:00:00Z')).toBe('2027-01-19T12:00:00.000Z')
    expect(at('2026-12-19T12:00:00Z', yearly)).toBe('2027-12-19T12:00:00.000Z')
  })
  it('does not run over into the next month when a month is too short', () => {
    expect(at('2027-01-31T08:00:00Z')).toBe('2027-02-28T08:00:00.000Z')
    expect(at('2028-01-31T08:00:00Z')).toBe('2028-02-29T08:00:00.000Z')
    expect(at('2028-02-29T08:00:00Z', yearly)).toBe('2029-02-28T08:00:00.000Z')
  })
})

describe('the plans', () => {
  it('are a month and a year, with a price for each', () => {
    expect(PLANS.map((p) => p.id)).toEqual(['plus_monthly', 'plus_yearly'])
    for (const p of PLANS) expect(p.price).toBeGreaterThan(0)
    expect(planById('nope')).toBeUndefined()
  })
})
