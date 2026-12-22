import type { SupabaseClient } from '@supabase/supabase-js'
import { PLAN_IDS, type PlanId, type Subscription } from './billing'
import { saveSubscription } from '../state/subscription'

/**
 * The grown-up's side of real billing (D-082). Everything that touches money happens on Stripe's own pages and in the
 * billing Edge Function; here the app only asks for an address to go to and reads back what the account holds.
 */

/** Only Stripe's own pages are followed: an address that is anywhere else, or not https, is not. */
export function stripeAddress(value: unknown): string | null {
  if (typeof value !== 'string') return null
  try {
    const url = new URL(value)
    const host = url.hostname
    return url.protocol === 'https:' &&
      (host === 'stripe.com' || host.endsWith('.stripe.com'))
      ? url.toString()
      : null
  } catch {
    return null
  }
}

export type Address = { ok: true; url: string } | { ok: false }

/**
 * The country the device's language setting names (`en-IN` is India), or nothing. It is only a hint for the price tier,
 * sent with the request: the server believes its own measurement first and keeps neither (D-083).
 */
export function countryHint(
  language: string | undefined = typeof navigator === 'undefined'
    ? undefined
    : navigator.language,
): string | undefined {
  const region = /^[A-Za-z]{2,3}-(?:[A-Za-z]{4}-)?([A-Za-z]{2})$/.exec(
    language ?? '',
  )?.[1]
  return region?.toUpperCase()
}

export interface Quote {
  id: PlanId
  /** in the smallest unit of the currency, as Stripe counts it */
  amount: number
  currency: string
}

async function ask(
  client: SupabaseClient,
  route: 'checkout' | 'portal',
  body?: Record<string, unknown>,
): Promise<Address> {
  try {
    const { data, error } = await client.functions.invoke(`billing/${route}`, {
      body,
    })
    const url = error ? null : stripeAddress((data as { url?: unknown })?.url)
    return url ? { ok: true, url } : { ok: false }
  } catch {
    return { ok: false }
  }
}

/** Where to pay for a plan. The price is the server's, never sent from here. */
export function startCheckout(
  client: SupabaseClient,
  plan: PlanId,
): Promise<Address> {
  return ask(client, 'checkout', { plan, country: countryHint() })
}

/** What each plan costs this grown-up, read from Stripe's own prices through the billing function, or null. */
export async function fetchPrices(
  client: SupabaseClient,
): Promise<Quote[] | null> {
  try {
    const { data, error } = await client.functions.invoke('billing/prices', {
      body: { country: countryHint() },
    })
    const plans = (data as { plans?: unknown })?.plans
    if (error || !Array.isArray(plans)) return null
    const quotes = plans.filter(
      (p): p is Quote =>
        !!p &&
        PLAN_IDS.includes((p as Quote).id) &&
        Number.isFinite((p as Quote).amount) &&
        typeof (p as Quote).currency === 'string' &&
        /^[A-Za-z]{3}$/.test((p as Quote).currency),
    )
    return quotes.length === PLAN_IDS.length ? quotes : null
  } catch {
    return null
  }
}

/** Where to manage or cancel. */
export function openPortal(client: SupabaseClient): Promise<Address> {
  return ask(client, 'portal')
}

/**
 * Brings this device in line with the signed-in grown-up's subscription. The database lets a grown-up read only their
 * own row, so no id is sent. A read that fails leaves the device as it was: a bad connection never shuts what was paid
 * for.
 */
export async function syncSubscription(
  client: SupabaseClient,
): Promise<'saved' | 'none' | 'failed'> {
  try {
    const { data, error } = await client
      .from('subscriptions')
      .select('plan, status, current_period_end, cancel_at_period_end')
      .maybeSingle()
    if (error) return 'failed'
    if (!data) {
      saveSubscription(null)
      return 'none'
    }
    const row = data as Record<string, unknown>
    if (
      !PLAN_IDS.includes(row.plan as PlanId) ||
      !['trialing', 'active', 'canceled', 'expired'].includes(
        row.status as string,
      ) ||
      typeof row.current_period_end !== 'string'
    )
      return 'failed'
    const record: Subscription = {
      plan: row.plan as PlanId,
      status: row.status as Subscription['status'],
      currentPeriodEnd: new Date(row.current_period_end).toISOString(),
      cancelAtPeriodEnd: row.cancel_at_period_end === true,
      provider: 'stripe',
    }
    saveSubscription(record)
    return 'saved'
  } catch {
    return 'failed'
  }
}
