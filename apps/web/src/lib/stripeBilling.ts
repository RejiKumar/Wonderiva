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
  return ask(client, 'checkout', { plan })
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
