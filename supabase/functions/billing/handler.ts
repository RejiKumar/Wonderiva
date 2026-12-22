// The request handling of the billing function (SUB-8..SUB-12, D-082), kept free of Deno globals and of any import
// by address so that it can be tested in Node. index.ts supplies the real clients and environment.
//
// Three routes, told apart by the last part of the path:
//   POST .../checkout  a signed-in grown-up asks to subscribe: answers with the address of Stripe's hosted checkout.
//   POST .../portal    a signed-in grown-up asks to manage or cancel: answers with the address of Stripe's portal.
//   POST .../webhook   Stripe reports a change. Believed only when the signature is right. The one writer of
//                      `public.subscriptions`, which no API role can write.
//
// No card detail ever reaches this project: checkout and the portal are Stripe's own pages. Nothing here is sent a
// child's data, and nothing about a child is sent to Stripe: the only identifier is the grown-up's account id.

export interface UserClient {
  auth: {
    getUser(): Promise<{
      data: { user: { id: string } | null }
      error: unknown
    }>
  }
}

export interface Row {
  parent_id: string
  plan: string
  status: string
  current_period_end: string
  cancel_at_period_end: boolean
  provider: 'stripe'
  provider_ref: string | null
  updated_at: string
}

export interface AdminClient {
  from(table: 'subscriptions'): {
    select(columns: string): {
      eq(
        column: string,
        value: string,
      ): {
        maybeSingle(): Promise<{
          data: Record<string, unknown> | null
          error: { message: string } | null
        }>
      }
    }
    upsert(
      row: Row,
      options: { onConflict: string },
    ): Promise<{ error: { message: string } | null }>
  }
}

export interface Dependencies {
  env(name: string): string | undefined
  createClient(
    url: string,
    key: string,
    options?: Record<string, unknown>,
  ): UserClient & Partial<AdminClient>
  fetch(url: string, init: RequestInit): Promise<Response>
  /** seconds since 1970 */
  now(): number
  /** Server-side log only. Nothing logged here is sent to the caller. Never log a key, a signature or a body. */
  log(message: string): void
}

export const PLAN_KEYS = ['plus_monthly', 'plus_yearly'] as const
type PlanKey = (typeof PLAN_KEYS)[number]

/**
 * Regional prices (D-083). A grown-up pays the price of the tier of their country: `standard`, or `lower` where
 * the standard price is out of reach for most families. What a tier costs is set in Stripe, not here: each tier has its
 * own price ids in the function's settings (`STRIPE_PRICE_PLUS_MONTHLY`, `..._YEARLY`, and the same with `_LOWER`),
 * and a tier with no price set uses the standard one, so a missing setting never stops a sale or a payment.
 */
export const TIERS = ['standard', 'lower'] as const
export type Tier = (typeof TIERS)[number]

/**
 * The countries of the lower tier. A placeholder list, an owner decision (D-083): countries where the average income
 * makes the standard price a large part of a month's wage. Codes are ISO 3166-1 alpha-2.
 */
export const LOWER_TIER_COUNTRIES: ReadonlySet<string> = new Set([
  'AR',
  'BD',
  'BO',
  'BR',
  'CO',
  'EC',
  'EG',
  'ET',
  'GH',
  'ID',
  'IN',
  'KE',
  'LK',
  'MA',
  'MM',
  'MX',
  'NG',
  'NP',
  'PE',
  'PH',
  'PK',
  'PY',
  'RW',
  'SN',
  'TH',
  'TN',
  'TR',
  'TZ',
  'UA',
  'UG',
  'VN',
  'ZA',
  'ZM',
])

const COUNTRY = /^[A-Za-z]{2}$/

/**
 * The country of the request, as a code, or null. The platform's own measurement (a header the edge sets from the
 * address of the caller, `cf-ipcountry` unless `COUNTRY_HEADER` names another) is believed first. Only where there
 * is none is the hint the app sends from the device's language setting used: a hint is the caller's word, so it can
 * only lower the price for someone who says so. That is accepted for a price tier (D-083); it is never used for
 * anything else, and the country is neither stored nor logged.
 */
export function countryOf(
  req: Request,
  deps: Dependencies,
  hint: unknown,
): string | null {
  const measured = req.headers.get(deps.env('COUNTRY_HEADER') || 'cf-ipcountry')
  if (measured && COUNTRY.test(measured.trim()))
    return measured.trim().toUpperCase()
  if (typeof hint === 'string' && COUNTRY.test(hint)) return hint.toUpperCase()
  return null
}

export function tierOf(country: string | null): Tier {
  return country && LOWER_TIER_COUNTRIES.has(country) ? 'lower' : 'standard'
}

const PRICE_SETTING: Record<PlanKey, string> = {
  plus_monthly: 'STRIPE_PRICE_PLUS_MONTHLY',
  plus_yearly: 'STRIPE_PRICE_PLUS_YEARLY',
}

/** The Stripe price id for a plan in a tier: the tier's own, else the standard one, else none. */
export function priceFor(
  deps: Dependencies,
  plan: PlanKey,
  tier: Tier,
): string | null {
  const base = PRICE_SETTING[plan]
  return (
    (tier === 'lower' ? deps.env(`${base}_LOWER`) : undefined) ||
    deps.env(base) ||
    null
  )
}

/** How old a signed event may be before it is refused, in seconds (Stripe's own default). */
export const TOLERANCE = 300

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(
  body: unknown,
  status: number,
  extra: HeadersInit = {},
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', ...extra },
  })
}

const STRIPE = 'https://api.stripe.com/v1'

function form(fields: Record<string, string>): string {
  return new URLSearchParams(fields).toString()
}

async function hmacHex(secret: string, text: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const mac = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(text),
  )
  return [...new Uint8Array(mac)]
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}

/** Comparison that takes the same time wherever the two differ. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  return diff === 0
}

/**
 * Whether a Stripe-Signature header is right for this exact body: `t=<seconds>,v1=<hmac>[,v1=<hmac>]`, the hmac being
 * SHA-256 over `<t>.<body>` keyed with the endpoint's signing secret. An old timestamp is refused (replay).
 */
export async function signatureOk(
  body: string,
  header: string | null,
  secret: string,
  now: number,
): Promise<boolean> {
  if (!header || !secret) return false
  let t = ''
  const given: string[] = []
  for (const part of header.split(',')) {
    const at = part.indexOf('=')
    if (at < 0) continue
    const k = part.slice(0, at).trim()
    const v = part.slice(at + 1).trim()
    if (k === 't') t = v
    else if (k === 'v1') given.push(v)
  }
  const stamp = Number(t)
  if (!t || !Number.isFinite(stamp) || given.length === 0) return false
  if (Math.abs(now - stamp) > TOLERANCE) return false
  const expected = await hmacHex(secret, `${t}.${body}`)
  return given.some((g) => same(g, expected))
}

/** What a Stripe subscription status means here: whether it has been paid for, and so whether it opens anything. */
export function statusOf(stripeStatus: string): string | null {
  switch (stripeStatus) {
    case 'trialing':
      return 'trialing'
    // A card that failed is retried by Stripe for days; access lasts to the end of the period already paid for.
    case 'active':
    case 'past_due':
      return 'active'
    case 'canceled':
    case 'unpaid':
    case 'incomplete_expired':
    case 'paused':
      return 'expired'
    // 'incomplete': the first payment has not happened. Nothing is recorded until it does.
    default:
      return null
  }
}

interface StripeSubscription {
  id?: string
  customer?: string
  status?: string
  cancel_at_period_end?: boolean
  current_period_end?: number
  metadata?: Record<string, string>
  items?: {
    data?: Array<{
      current_period_end?: number
      price?: { id?: string }
    }>
  }
}

function planOf(deps: Dependencies, sub: StripeSubscription): PlanKey | null {
  const price = sub.items?.data?.[0]?.price?.id
  if (!price) return null
  // a price of any tier is the same plan
  for (const plan of PLAN_KEYS)
    for (const setting of [PRICE_SETTING[plan], `${PRICE_SETTING[plan]}_LOWER`])
      if (price === deps.env(setting)) return plan
  return null
}

/** Newer Stripe API versions keep the period on the item, older ones on the subscription. */
function periodEndOf(sub: StripeSubscription): number | null {
  const end = sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end
  return typeof end === 'number' && Number.isFinite(end) ? end : null
}

async function stripeCall(
  deps: Dependencies,
  method: 'GET' | 'POST',
  path: string,
  fields?: Record<string, string>,
  idempotencyKey?: string,
): Promise<{ ok: boolean; body: Record<string, unknown> }> {
  const key = deps.env('STRIPE_SECRET_KEY') ?? ''
  const headers: Record<string, string> = { Authorization: `Bearer ${key}` }
  if (fields) headers['Content-Type'] = 'application/x-www-form-urlencoded'
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey
  const response = await deps.fetch(`${STRIPE}${path}`, {
    method,
    headers,
    body: fields ? form(fields) : undefined,
  })
  let body: Record<string, unknown> = {}
  try {
    body = (await response.json()) as Record<string, unknown>
  } catch {
    // a body that is not JSON is a failure all the same
  }
  return { ok: response.ok, body }
}

const BEARER = /^Bearer\s+\S+$/i

async function signedIn(
  req: Request,
  deps: Dependencies,
  url: string,
  anon: string,
): Promise<string | null> {
  const authHeader = req.headers.get('Authorization') ?? ''
  if (!BEARER.test(authHeader)) return null
  // The user is taken from the token, never from the request body.
  const caller = deps.createClient(url, anon, {
    global: { headers: { Authorization: authHeader } },
  })
  const { data, error } = await caller.auth.getUser()
  return error || !data.user ? null : data.user.id
}

function admin(deps: Dependencies, url: string, service: string): AdminClient {
  return deps.createClient(url, service, {
    auth: { persistSession: false },
  }) as unknown as AdminClient
}

export async function handle(
  req: Request,
  deps: Dependencies,
): Promise<Response> {
  if (req.method === 'OPTIONS')
    return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST')
    return json({ error: 'Method not allowed' }, 405, {
      Allow: 'POST, OPTIONS',
    })

  const route = new URL(req.url).pathname.replace(/\/+$/, '').split('/').pop()
  if (
    route !== 'checkout' &&
    route !== 'portal' &&
    route !== 'prices' &&
    route !== 'webhook'
  )
    return json({ error: 'Not found' }, 404)

  const supabaseUrl = deps.env('SUPABASE_URL')
  const anonKey = deps.env('SUPABASE_ANON_KEY')
  const serviceKey = deps.env('SUPABASE_SERVICE_ROLE_KEY')
  const stripeKey = deps.env('STRIPE_SECRET_KEY')
  const site = deps.env('SITE_URL')
  // Which one is missing is not said to the caller.
  if (!supabaseUrl || !anonKey || !serviceKey || !stripeKey || !site) {
    deps.log('billing: the function environment is incomplete')
    return json({ error: 'Server is not configured' }, 500)
  }

  try {
    if (route === 'webhook')
      return await webhook(req, deps, supabaseUrl, serviceKey)

    const userId = await signedIn(req, deps, supabaseUrl, anonKey)
    if (!userId) return json({ error: 'Unauthorized' }, 401)
    const db = admin(deps, supabaseUrl, serviceKey)
    const { data: row, error } = await db
      .from('subscriptions')
      .select('status,current_period_end,provider_ref')
      .eq('parent_id', userId)
      .maybeSingle()
    if (error) {
      deps.log(`billing: reading the subscription failed: ${error.message}`)
      return json({ error: 'Could not start' }, 500)
    }
    const back = site.replace(/\/+$/, '')

    if (route === 'prices') {
      // what each plan costs this grown-up, from Stripe's own price, so that what is shown is what is charged
      let hint: unknown
      try {
        hint = ((await req.json()) as { country?: unknown }).country
      } catch {
        hint = undefined
      }
      const tier = tierOf(countryOf(req, deps, hint))
      const plans: Array<{ id: PlanKey; amount: number; currency: string }> = []
      for (const id of PLAN_KEYS) {
        const price = priceFor(deps, id, tier)
        if (!price) {
          deps.log('billing: a price is not configured')
          return json({ error: 'Server is not configured' }, 500)
        }
        const got = await stripeCall(
          deps,
          'GET',
          `/prices/${encodeURIComponent(price)}`,
        )
        const amount = got.body.unit_amount
        const currency = got.body.currency
        if (
          !got.ok ||
          typeof amount !== 'number' ||
          typeof currency !== 'string'
        ) {
          deps.log('billing: a price could not be read from the provider')
          return json({ error: 'Could not start' }, 502)
        }
        plans.push({ id, amount, currency })
      }
      return json({ tier, plans }, 200)
    }

    if (route === 'portal') {
      const customer = row?.provider_ref
      if (typeof customer !== 'string' || !customer)
        return json({ error: 'No subscription' }, 404)
      const made = await stripeCall(deps, 'POST', '/billing_portal/sessions', {
        customer,
        return_url: `${back}/parent`,
      })
      return answer(deps, made, 'portal')
    }

    // checkout
    let plan: unknown
    let hint: unknown
    try {
      const asked = (await req.json()) as { plan?: unknown; country?: unknown }
      plan = asked.plan
      hint = asked.country
    } catch {
      return json({ error: 'Bad request' }, 400)
    }
    if (!PLAN_KEYS.includes(plan as PlanKey))
      return json({ error: 'Bad request' }, 400)
    const price = priceFor(
      deps,
      plan as PlanKey,
      tierOf(countryOf(req, deps, hint)),
    )
    if (!price) {
      deps.log('billing: a price is not configured')
      return json({ error: 'Server is not configured' }, 500)
    }
    // Someone who is already paid up is not charged twice.
    if (
      row &&
      (row.status === 'active' || row.status === 'trialing') &&
      Date.parse(String(row.current_period_end)) > deps.now() * 1000
    )
      return json({ error: 'Already subscribed' }, 409)

    const fields: Record<string, string> = {
      mode: 'subscription',
      'line_items[0][price]': price,
      'line_items[0][quantity]': '1',
      client_reference_id: userId,
      'subscription_data[metadata][parent_id]': userId,
      success_url: `${back}/parent?plus=success`,
      cancel_url: `${back}/parent?plus=cancel`,
    }
    // A grown-up who has paid before keeps their Stripe customer.
    if (typeof row?.provider_ref === 'string' && row.provider_ref)
      fields.customer = row.provider_ref
    const made = await stripeCall(
      deps,
      'POST',
      '/checkout/sessions',
      fields,
      // one click, one session: a double click inside the same minute is the same request to Stripe
      `checkout-${userId}-${plan as string}-${Math.floor(deps.now() / 60)}`,
    )
    return answer(deps, made, 'checkout')
  } catch (error) {
    deps.log(
      `billing: unexpected failure: ${error instanceof Error ? error.message : 'unknown'}`,
    )
    return json({ error: 'Could not complete' }, 500)
  }
}

function answer(
  deps: Dependencies,
  made: { ok: boolean; body: Record<string, unknown> },
  what: string,
): Response {
  const address = made.body.url
  if (
    !made.ok ||
    typeof address !== 'string' ||
    !address.startsWith('https://')
  ) {
    const detail = (made.body.error as { message?: string } | undefined)
      ?.message
    deps.log(
      `billing: ${what} was refused by the provider: ${detail ?? 'no detail'}`,
    )
    return json({ error: 'Could not start' }, 502)
  }
  return json({ url: address }, 200)
}

async function webhook(
  req: Request,
  deps: Dependencies,
  supabaseUrl: string,
  serviceKey: string,
): Promise<Response> {
  const secret = deps.env('STRIPE_WEBHOOK_SECRET')
  if (!secret) {
    deps.log('billing: the signing secret is not configured')
    return json({ error: 'Server is not configured' }, 500)
  }
  // The signature is over the exact bytes received, so the body is read as text and parsed only after it is believed.
  const body = await req.text()
  if (
    !(await signatureOk(
      body,
      req.headers.get('Stripe-Signature'),
      secret,
      deps.now(),
    ))
  )
    return json({ error: 'Bad signature' }, 400)

  let event: { type?: string; data?: { object?: StripeSubscription } }
  try {
    event = JSON.parse(body)
  } catch {
    return json({ error: 'Bad request' }, 400)
  }
  const type = event.type ?? ''
  if (!type.startsWith('customer.subscription.')) return json({ ok: true }, 200)
  const id = event.data?.object?.id
  if (!id || !/^sub_[A-Za-z0-9_]+$/.test(id)) return json({ ok: true }, 200)

  // The state is read again from Stripe rather than taken from the event: events can arrive late or out of order,
  // and what Stripe holds now is the truth. The event is only the news that something changed.
  const fetched = await stripeCall(deps, 'GET', `/subscriptions/${id}`)
  if (!fetched.ok) {
    deps.log('billing: could not read the subscription from the provider')
    return json({ error: 'Try again' }, 500)
  }
  const sub = fetched.body as StripeSubscription
  const parent = sub.metadata?.parent_id
  const status = statusOf(sub.status ?? '')
  const plan = planOf(deps, sub)
  const end = periodEndOf(sub)
  if (!parent || !status || !plan || end === null) {
    // not one of ours, not paid yet, or a price this project does not know: nothing to record, nothing to retry
    deps.log(`billing: ${type} was not recorded`)
    return json({ ok: true }, 200)
  }
  const { error } = await admin(deps, supabaseUrl, serviceKey)
    .from('subscriptions')
    .upsert(
      {
        parent_id: parent,
        plan,
        status,
        current_period_end: new Date(end * 1000).toISOString(),
        cancel_at_period_end: sub.cancel_at_period_end === true,
        provider: 'stripe',
        provider_ref: typeof sub.customer === 'string' ? sub.customer : null,
        updated_at: new Date(deps.now() * 1000).toISOString(),
      },
      { onConflict: 'parent_id' },
    )
  if (error) {
    // A 500 makes Stripe send it again. The detail stays in the log.
    deps.log(`billing: recording the subscription failed: ${error.message}`)
    return json({ error: 'Try again' }, 500)
  }
  return json({ ok: true }, 200)
}
