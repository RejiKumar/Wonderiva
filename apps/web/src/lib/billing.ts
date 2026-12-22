/**
 * Wonder Plus: what a subscription is and what it opens (SUB-1..SUB-6).
 *
 * Billing has a mode. `off` (the default, and the only one a release build accepts today) means there is no paywall
 * at all: every item opens, as before. `test` is for development and the end-to-end tests: the paywall is on, and a
 * grown-up can start a TEST subscription that takes no money and is kept on this device only. A real payment
 * provider is a separate, owner-gated step (decision D-081); nothing here talks to one.
 */

export type BillingMode = 'off' | 'test' | 'stripe'

/**
 * The mode this build was made with. Anything but `test` or `stripe` is `off`, so a typo never switches a paywall on.
 * `stripe` is real billing through Stripe's hosted pages (D-082): it needs the billing function deployed, which is
 * owner-gated, and a release build does not accept it yet.
 */
export function billingMode(
  value: unknown = import.meta.env.VITE_BILLING,
): BillingMode {
  return value === 'test' || value === 'stripe' ? value : 'off'
}

export const PLAN_IDS = ['plus_monthly', 'plus_yearly'] as const
export type PlanId = (typeof PLAN_IDS)[number]

export interface Plan {
  id: PlanId
  /** how many months one payment covers */
  months: number
  /** Placeholder prices, an owner decision (D-081). Shown to grown-ups only, never to a child. */
  price: number
  currency: 'USD'
}

export const PLANS: readonly Plan[] = [
  { id: 'plus_monthly', months: 1, price: 4.99, currency: 'USD' },
  { id: 'plus_yearly', months: 12, price: 39.99, currency: 'USD' },
]

export type SubscriptionStatus = 'trialing' | 'active' | 'canceled' | 'expired'

/** What is known of a grown-up's subscription: the columns of `public.subscriptions`, as the app reads them. */
export interface Subscription {
  plan: PlanId
  status: SubscriptionStatus
  /** ISO time: the end of what has been paid for */
  currentPeriodEnd: string
  cancelAtPeriodEnd: boolean
  provider: 'test' | 'stripe'
}

export type EntitlementState = 'none' | 'active' | 'canceling' | 'expired'

export interface Entitlement {
  /** whether the premium items open */
  premium: boolean
  state: EntitlementState
  /** the end of the paid period, when there is a subscription */
  until: Date | null
}

const NONE: Entitlement = { premium: false, state: 'none', until: null }

/**
 * What a subscription gives at a moment. Access lasts to the end of the paid period, also after cancelling; at and
 * after that moment, or when the provider says it expired, nothing is open.
 */
export function entitlementOf(
  subscription: Subscription | null,
  now: number = Date.now(),
): Entitlement {
  if (!subscription) return NONE
  const end = Date.parse(subscription.currentPeriodEnd)
  if (Number.isNaN(end)) return NONE
  const until = new Date(end)
  if (subscription.status === 'expired' || now >= end)
    return { premium: false, state: 'expired', until }
  if (subscription.status === 'canceled' || subscription.cancelAtPeriodEnd)
    return { premium: true, state: 'canceling', until }
  return { premium: true, state: 'active', until }
}

/** Whether an item is shut for this visitor. With billing off nothing is. */
export function isLocked(
  item: { access: 'free' | 'premium' },
  mode: BillingMode,
  entitlement: Entitlement,
): boolean {
  return mode !== 'off' && item.access === 'premium' && !entitlement.premium
}

/**
 * The end of the period one payment buys, counted from `from` in calendar months. A month that is too short for the
 * day takes its last day: 31 January plus one month is the last day of February, not the start of March.
 */
export function periodEnd(plan: Plan, from: Date): Date {
  const end = new Date(from)
  const day = end.getUTCDate()
  end.setUTCDate(1)
  end.setUTCMonth(end.getUTCMonth() + plan.months)
  const last = new Date(
    Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0),
  ).getUTCDate()
  end.setUTCDate(Math.min(day, last))
  return end
}

/** Currencies that have no minor unit: Stripe counts them in whole units, the others in hundredths (D-083). */
const WHOLE_UNIT = new Set([
  'bif',
  'clp',
  'djf',
  'gnf',
  'jpy',
  'kmf',
  'krw',
  'mga',
  'pyg',
  'rwf',
  'ugx',
  'vnd',
  'vuv',
  'xaf',
  'xof',
  'xpf',
])

/** An amount as Stripe counts it (the smallest unit of its currency), in the unit people say it in. */
export function majorUnits(amount: number, currency: string): number {
  return WHOLE_UNIT.has(currency.toLowerCase()) ? amount : amount / 100
}

export function planById(id: string): Plan | undefined {
  return PLANS.find((p) => p.id === id)
}
