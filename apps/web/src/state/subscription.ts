import { useEffect, useState, useSyncExternalStore } from 'react'
import {
  billingMode,
  entitlementOf,
  isLocked,
  periodEnd,
  planById,
  PLAN_IDS,
  type Entitlement,
  type PlanId,
  type Subscription,
} from '../lib/billing'
import { readJson, removeStored, writeJson } from '../lib/localState'

/**
 * The subscription as this device knows it. A child's device never signs in, so a grown-up's subscription opens the
 * premium items on the device through this one record. It holds no name, no email and no payment detail: only the
 * plan and the dates. In `test` billing it is made by the test checkout and nothing else; with real billing it is
 * what the grown-up's account reports when they sign in (not built: D-081).
 */
const KEY = 'subscription'
const EVENT = 'wonder-subscription'

function valid(value: unknown): value is Subscription {
  if (!value || typeof value !== 'object') return false
  const s = value as Record<string, unknown>
  return (
    PLAN_IDS.includes(s.plan as PlanId) &&
    ['trialing', 'active', 'canceled', 'expired'].includes(
      s.status as string,
    ) &&
    typeof s.currentPeriodEnd === 'string' &&
    typeof s.cancelAtPeriodEnd === 'boolean' &&
    (s.provider === 'test' || s.provider === 'stripe')
  )
}

let cached: { raw: string | null; value: Subscription | null } = {
  raw: null,
  value: null,
}

/** The stored record, or null. The same object is returned until the record changes (a store snapshot must be stable). */
export function readSubscription(): Subscription | null {
  const raw = storedText()
  if (raw === cached.raw) return cached.value
  const stored = readJson<unknown>(KEY, null)
  cached = { raw, value: valid(stored) ? stored : null }
  return cached.value
}

function storedText(): string | null {
  try {
    return window.localStorage.getItem('wonderiva.' + KEY)
  } catch {
    return null
  }
}

function changed() {
  window.dispatchEvent(new Event(EVENT))
}

function write(subscription: Subscription | null) {
  if (subscription) writeJson(KEY, subscription)
  else removeStored(KEY)
  changed()
}

/**
 * Keeps what the grown-up's account reports (or nothing) on this device. Only the sync of a signed-in grown-up calls
 * it (`syncSubscription`): a record of a provider other than Stripe is never replaced by it, and none is made from
 * the page.
 */
export function saveSubscription(subscription: Subscription | null): void {
  if (subscription && subscription.provider !== 'stripe') return
  if (!subscription && readSubscription()?.provider !== 'stripe') return
  write(subscription)
}

/** Starts a TEST subscription. Refused (false) unless this build has test billing. Takes no money. */
export function startTestSubscription(
  plan: PlanId,
  now: Date = new Date(),
): boolean {
  const chosen = planById(plan)
  if (billingMode() !== 'test' || !chosen) return false
  write({
    plan,
    status: 'active',
    currentPeriodEnd: periodEnd(chosen, now).toISOString(),
    cancelAtPeriodEnd: false,
    provider: 'test',
  })
  return true
}

/** Stops the renewal: access lasts to the end of the period already paid for. */
export function cancelAtPeriodEnd(): void {
  const s = readSubscription()
  if (s?.provider === 'test') write({ ...s, cancelAtPeriodEnd: true })
}

export function resumeSubscription(): void {
  const s = readSubscription()
  if (s?.provider === 'test') write({ ...s, cancelAtPeriodEnd: false })
}

/** Removes the record from this device (the tests, and "forget this device"). */
export function clearSubscription(): void {
  write(null)
}

function subscribe(callback: () => void) {
  window.addEventListener(EVENT, callback)
  window.addEventListener('storage', callback)
  return () => {
    window.removeEventListener(EVENT, callback)
    window.removeEventListener('storage', callback)
  }
}

const MAX_WAIT = 2 ** 31 - 1

/** The subscription of this device, what it gives now, and whether an item is shut. Updates when the period ends. */
export function useAccess(): {
  mode: ReturnType<typeof billingMode>
  subscription: Subscription | null
  entitlement: Entitlement
  locked: (item: { access: 'free' | 'premium' }) => boolean
} {
  const subscription = useSyncExternalStore(
    subscribe,
    readSubscription,
    () => null,
  )
  const [now, setNow] = useState(() => Date.now())
  const mode = billingMode()
  useEffect(() => {
    const end = subscription ? Date.parse(subscription.currentPeriodEnd) : NaN
    if (Number.isNaN(end) || end <= Date.now()) return
    const timer = window.setTimeout(
      () => setNow(Date.now()),
      Math.min(end - Date.now() + 50, MAX_WAIT),
    )
    return () => window.clearTimeout(timer)
  }, [subscription])
  const entitlement = entitlementOf(subscription, now)
  return {
    mode,
    subscription,
    entitlement,
    locked: (item) => isLocked(item, mode, entitlement),
  }
}
