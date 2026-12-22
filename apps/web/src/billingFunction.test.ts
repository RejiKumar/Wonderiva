import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  handle,
  countryOf,
  priceFor,
  signatureOk,
  statusOf,
  tierOf,
  TOLERANCE,
  type Dependencies,
  type Row,
} from '../../../supabase/functions/billing/handler'

// SUB-8..SUB-12 (D-082): the billing function starts Stripe's hosted checkout and portal for a signed-in grown-up,
// and is the only writer of `subscriptions`, believing Stripe only when its signature is right. Run against the
// handler with stand-in clients and a stand-in Stripe: nothing here reaches Stripe, Supabase or the network.
const URL_ = 'https://abcdefghijklmnopqrst.supabase.co'
const ANON = 'anon-key-invented'
const SERVICE = 'service-key-invented-secret'
const SK = 'sk_test_invented_secret_key'
const WHSEC = 'whsec_invented_signing_secret'
const SITE = 'https://wonder.example/app/'
const MONTHLY = 'price_monthly_invented'
const YEARLY = 'price_yearly_invented'
const TOKEN = 'Bearer token-of-parent-1'
const NOW = 1_800_000_000
const END = NOW + 30 * 86400

interface Call {
  url: string
  method: string
  headers: Record<string, string>
  body: URLSearchParams | null
}

function setup(
  opts: {
    env?: Record<string, string | undefined>
    user?: { id: string } | null
    row?: Record<string, unknown> | null
    readError?: boolean
    upsertError?: boolean
    stripe?: (call: Call) => { status: number; body: unknown }
  } = {},
) {
  const calls: Call[] = []
  const written: Row[] = []
  const logs: string[] = []
  const created: string[] = []
  const env: Record<string, string | undefined> = {
    SUPABASE_URL: URL_,
    SUPABASE_ANON_KEY: ANON,
    SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    STRIPE_SECRET_KEY: SK,
    STRIPE_WEBHOOK_SECRET: WHSEC,
    STRIPE_PRICE_PLUS_MONTHLY: MONTHLY,
    STRIPE_PRICE_PLUS_YEARLY: YEARLY,
    SITE_URL: SITE,
    ...opts.env,
  }
  const deps: Dependencies = {
    env: (name) => env[name],
    now: () => NOW,
    log: (m) => logs.push(m),
    createClient(_url, key) {
      created.push(key)
      return {
        auth: {
          getUser: async () => ({
            data: {
              user: opts.user === undefined ? { id: 'parent-1' } : opts.user,
            },
            error: opts.user === null ? { message: 'invalid JWT' } : null,
          }),
        },
        from: () => ({
          select: () => ({
            eq: () => ({
              maybeSingle: async () =>
                opts.readError
                  ? { data: null, error: { message: 'read broke' } }
                  : { data: opts.row ?? null, error: null },
            }),
          }),
          upsert: async (row: Row) => {
            if (opts.upsertError) return { error: { message: 'write broke' } }
            written.push(row)
            return { error: null }
          },
        }),
      }
    },
    fetch: async (url, init) => {
      const raw = String(init.body ?? '')
      const call: Call = {
        url,
        method: init.method ?? 'GET',
        headers: init.headers as Record<string, string>,
        body: raw ? new URLSearchParams(raw) : null,
      }
      calls.push(call)
      const r = opts.stripe?.(call) ?? {
        status: 200,
        body: { url: 'https://checkout.stripe.com/c/pay/cs_test_1' },
      }
      return new Response(JSON.stringify(r.body), { status: r.status })
    },
  }
  return { deps, calls, written, logs, created }
}

const post = (
  route: string,
  body?: unknown,
  headers: Record<string, string> = { Authorization: TOKEN },
) =>
  new Request(`https://f.example/functions/v1/billing/${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
const read = async (r: Response) => JSON.parse(await r.text())

function sign(body: string, t = NOW, secret = WHSEC) {
  return `t=${t},v1=${createHmac('sha256', secret).update(`${t}.${body}`).digest('hex')}`
}
function event(type: string, id = 'sub_123') {
  return JSON.stringify({ type, data: { object: { id } } })
}
const hook = (body: string, signature: string | null = sign(body)) =>
  new Request('https://f.example/functions/v1/billing/webhook', {
    method: 'POST',
    headers: signature ? { 'Stripe-Signature': signature } : {},
    body,
  })

const subscription = (over: Record<string, unknown> = {}) => ({
  id: 'sub_123',
  customer: 'cus_1',
  status: 'active',
  cancel_at_period_end: false,
  metadata: { parent_id: 'parent-1' },
  items: { data: [{ current_period_end: END, price: { id: MONTHLY } }] },
  ...over,
})

describe('what the function accepts at all', () => {
  it('answers the browser preflight without a token or a client', async () => {
    const t = setup()
    const r = await handle(
      new Request('https://f.example/billing/checkout', { method: 'OPTIONS' }),
      t.deps,
    )
    expect(r.status).toBe(200)
    expect(r.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS')
    expect(t.created).toEqual([])
  })

  it.each(['GET', 'PUT', 'PATCH', 'DELETE'])('refuses a %s', async (method) => {
    const t = setup()
    const r = await handle(
      new Request('https://f.example/billing/checkout', {
        method,
        headers: { Authorization: TOKEN },
      }),
      t.deps,
    )
    expect(r.status).toBe(405)
    expect(t.calls).toEqual([])
  })

  it('has no other route than checkout, portal and webhook', async () => {
    const t = setup()
    const r = await handle(post('refund', { plan: 'plus_monthly' }), t.deps)
    expect(r.status).toBe(404)
    expect(t.calls).toEqual([])
  })

  it.each([
    'SUPABASE_URL',
    'SUPABASE_ANON_KEY',
    'SUPABASE_SERVICE_ROLE_KEY',
    'STRIPE_SECRET_KEY',
    'SITE_URL',
  ])('says nothing of which setting is missing (%s)', async (name) => {
    const t = setup({ env: { [name]: undefined } })
    const r = await handle(post('checkout', { plan: 'plus_monthly' }), t.deps)
    expect(r.status).toBe(500)
    expect(await read(r)).toEqual({ error: 'Server is not configured' })
    expect(t.calls).toEqual([])
  })
})

describe('checkout', () => {
  it.each([
    ['no Authorization header', {}],
    ['a Basic credential', { Authorization: 'Basic dXNlcjpwdw==' }],
    ['a Bearer with no token', { Authorization: 'Bearer' }],
  ])('refuses %s, and asks Stripe for nothing', async (_, headers) => {
    const t = setup()
    const r = await handle(
      post('checkout', { plan: 'plus_monthly' }, headers),
      t.deps,
    )
    expect(r.status).toBe(401)
    expect(t.calls).toEqual([])
    expect(t.created).toEqual([])
  })

  it('refuses a token the platform does not accept, and never makes the service client', async () => {
    const t = setup({ user: null })
    const r = await handle(post('checkout', { plan: 'plus_monthly' }), t.deps)
    expect(r.status).toBe(401)
    expect(t.calls).toEqual([])
    expect(t.created).toEqual([ANON])
  })

  it.each([
    ['no body', undefined],
    ['a plan that does not exist', { plan: 'plus_lifetime' }],
    ['a price in the body', { plan: 'plus_monthly', price: 'price_free' }],
    ['no plan', {}],
  ])('rejects %s', async (_, body) => {
    const t = setup()
    const r = await handle(post('checkout', body), t.deps)
    // a stray field is ignored, not obeyed: only a known plan name passes
    if (body && 'price' in (body as object)) expect(r.status).toBe(200)
    else expect(r.status).toBe(400)
    expect(t.calls.every((c) => !c.body?.has('price'))).toBe(true)
  })

  it('starts a monthly subscription at Stripe with the price held by the server, for the token’s user', async () => {
    const t = setup()
    const r = await handle(
      post('checkout', {
        plan: 'plus_monthly',
        user_id: 'victim',
        client_reference_id: 'victim',
        success_url: 'https://evil.example/',
      }),
      t.deps,
    )
    expect(r.status).toBe(200)
    expect(await read(r)).toEqual({
      url: 'https://checkout.stripe.com/c/pay/cs_test_1',
    })
    expect(t.calls).toHaveLength(1)
    const c = t.calls[0]!
    expect(c.url).toBe('https://api.stripe.com/v1/checkout/sessions')
    expect(c.headers.Authorization).toBe(`Bearer ${SK}`)
    expect(c.body!.get('mode')).toBe('subscription')
    expect(c.body!.get('line_items[0][price]')).toBe(MONTHLY)
    expect(c.body!.get('client_reference_id')).toBe('parent-1')
    expect(c.body!.get('subscription_data[metadata][parent_id]')).toBe(
      'parent-1',
    )
    // the addresses to come back to are the site's own, never one from the request
    expect(c.body!.get('success_url')).toBe(
      `${SITE.replace(/\/$/, '')}/parent?plus=success`,
    )
    expect(c.body!.get('cancel_url')).toBe(
      `${SITE.replace(/\/$/, '')}/parent?plus=cancel`,
    )
    expect(JSON.stringify([...c.body!.entries()])).not.toContain('victim')
    expect(JSON.stringify([...c.body!.entries()])).not.toContain('evil')
    expect(c.headers['Idempotency-Key']).toMatch(
      /^checkout-parent-1-plus_monthly-/,
    )
  })

  it('uses the yearly price for the yearly plan, and the customer of an earlier payment', async () => {
    const t = setup({
      row: {
        status: 'expired',
        current_period_end: '2026-01-01T00:00:00Z',
        provider_ref: 'cus_old',
      },
    })
    const r = await handle(post('checkout', { plan: 'plus_yearly' }), t.deps)
    expect(r.status).toBe(200)
    expect(t.calls[0]!.body!.get('line_items[0][price]')).toBe(YEARLY)
    expect(t.calls[0]!.body!.get('customer')).toBe('cus_old')
  })

  it('does not charge twice someone who is paid up', async () => {
    const t = setup({
      row: {
        status: 'active',
        current_period_end: new Date((NOW + 86400) * 1000).toISOString(),
        provider_ref: 'cus_1',
      },
    })
    const r = await handle(post('checkout', { plan: 'plus_yearly' }), t.deps)
    expect(r.status).toBe(409)
    expect(t.calls).toEqual([])
  })

  it('says nothing of why Stripe refused, and logs it without any key', async () => {
    const t = setup({
      stripe: () => ({
        status: 400,
        body: { error: { message: 'No such price' } },
      }),
    })
    const r = await handle(post('checkout', { plan: 'plus_monthly' }), t.deps)
    expect(r.status).toBe(502)
    expect(await read(r)).toEqual({ error: 'Could not start' })
    expect(t.logs.join('\n')).toContain('No such price')
    expect(t.logs.join('\n')).not.toContain(SK)
  })

  it('does not follow an address that is not https', async () => {
    const t = setup({
      stripe: () => ({ status: 200, body: { url: 'javascript:alert(1)' } }),
    })
    const r = await handle(post('checkout', { plan: 'plus_monthly' }), t.deps)
    expect(r.status).toBe(502)
  })

  it('fails closed when it cannot read the subscription', async () => {
    const t = setup({ readError: true })
    const r = await handle(post('checkout', { plan: 'plus_monthly' }), t.deps)
    expect(r.status).toBe(500)
    expect(t.calls).toEqual([])
  })
})

describe('portal', () => {
  it('has nothing to open for someone who has never subscribed', async () => {
    const t = setup()
    const r = await handle(post('portal'), t.deps)
    expect(r.status).toBe(404)
    expect(t.calls).toEqual([])
  })

  it('opens the portal of the token’s own customer and returns to the parent area', async () => {
    const t = setup({
      row: { status: 'active', current_period_end: 'x', provider_ref: 'cus_1' },
      stripe: () => ({
        status: 200,
        body: { url: 'https://billing.stripe.com/p/session/x' },
      }),
    })
    const r = await handle(post('portal', { customer: 'cus_victim' }), t.deps)
    expect(r.status).toBe(200)
    expect(t.calls[0]!.url).toBe(
      'https://api.stripe.com/v1/billing_portal/sessions',
    )
    expect(t.calls[0]!.body!.get('customer')).toBe('cus_1')
    expect(t.calls[0]!.body!.get('return_url')).toBe(
      'https://wonder.example/app/parent',
    )
  })

  it('refuses a caller with no token', async () => {
    const t = setup({ row: { provider_ref: 'cus_1' } })
    const r = await handle(post('portal', undefined, {}), t.deps)
    expect(r.status).toBe(401)
    expect(t.calls).toEqual([])
  })
})

describe('the signature of an event', () => {
  const body = '{"a":1}'
  it('accepts the right one', async () => {
    expect(await signatureOk(body, sign(body), WHSEC, NOW)).toBe(true)
  })
  it('accepts it when one of several v1 values is right (a secret being rolled)', async () => {
    const good = sign(body).split(',v1=')[1]
    expect(
      await signatureOk(
        body,
        `t=${NOW},v1=${'0'.repeat(64)},v1=${good}`,
        WHSEC,
        NOW,
      ),
    ).toBe(true)
  })
  it.each([
    ['a changed body', () => signatureOk(body + ' ', sign(body), WHSEC, NOW)],
    [
      'another secret',
      () => signatureOk(body, sign(body, NOW, 'whsec_other'), WHSEC, NOW),
    ],
    ['no header', () => signatureOk(body, null, WHSEC, NOW)],
    ['an empty header', () => signatureOk(body, '', WHSEC, NOW)],
    ['no v1', () => signatureOk(body, `t=${NOW}`, WHSEC, NOW)],
    [
      'no t',
      () => signatureOk(body, sign(body).replace(/^t=\d+,/, ''), WHSEC, NOW),
    ],
    [
      'a timestamp changed after signing',
      () =>
        signatureOk(
          body,
          sign(body).replace(`t=${NOW}`, `t=${NOW + 1}`),
          WHSEC,
          NOW,
        ),
    ],
    ['a short value', () => signatureOk(body, `t=${NOW},v1=abc`, WHSEC, NOW)],
    ['an empty secret', () => signatureOk(body, sign(body, NOW, ''), '', NOW)],
  ])('refuses %s', async (_, check) => {
    expect(await check()).toBe(false)
  })
  it('refuses an old one, and a one from the future, and takes one at the edge', async () => {
    expect(
      await signatureOk(body, sign(body, NOW - TOLERANCE - 1), WHSEC, NOW),
    ).toBe(false)
    expect(
      await signatureOk(body, sign(body, NOW + TOLERANCE + 1), WHSEC, NOW),
    ).toBe(false)
    expect(
      await signatureOk(body, sign(body, NOW - TOLERANCE), WHSEC, NOW),
    ).toBe(true)
  })
})

describe('what a status of Stripe means', () => {
  it.each([
    ['trialing', 'trialing'],
    ['active', 'active'],
    ['past_due', 'active'],
    ['canceled', 'expired'],
    ['unpaid', 'expired'],
    ['incomplete_expired', 'expired'],
    ['paused', 'expired'],
    ['incomplete', null],
    ['something new', null],
    ['', null],
  ])('%s is %s', (stripe, ours) => expect(statusOf(stripe)).toBe(ours))
})

describe('the webhook', () => {
  const stripeWith = (sub: unknown) => () => ({ status: 200, body: sub })

  it('is refused without a right signature, and reads and writes nothing', async () => {
    for (const request of [
      hook(event('customer.subscription.created'), null),
      hook(event('customer.subscription.created'), sign('other')),
      hook(
        event('customer.subscription.created'),
        sign(event('customer.subscription.created'), NOW - 1000),
      ),
    ]) {
      const t = setup({ stripe: stripeWith(subscription()) })
      const r = await handle(request, t.deps)
      expect(r.status).toBe(400)
      expect(t.calls).toEqual([])
      expect(t.written).toEqual([])
      expect(t.created).toEqual([])
    }
  })

  it('needs no token of a signed-in user: Stripe has none', async () => {
    const t = setup({ stripe: stripeWith(subscription()) })
    const r = await handle(hook(event('customer.subscription.created')), t.deps)
    expect(r.status).toBe(200)
  })

  it('records a new subscription from what Stripe holds, not from the event', async () => {
    const t = setup({ stripe: stripeWith(subscription()) })
    // the event claims another parent; only Stripe's own record counts
    const body = JSON.stringify({
      type: 'customer.subscription.created',
      data: {
        object: {
          id: 'sub_123',
          metadata: { parent_id: 'victim' },
          status: 'canceled',
        },
      },
    })
    const r = await handle(hook(body), t.deps)
    expect(r.status).toBe(200)
    expect(t.calls[0]!.url).toBe(
      'https://api.stripe.com/v1/subscriptions/sub_123',
    )
    expect(t.calls[0]!.method).toBe('GET')
    expect(t.written).toEqual([
      {
        parent_id: 'parent-1',
        plan: 'plus_monthly',
        status: 'active',
        current_period_end: new Date(END * 1000).toISOString(),
        cancel_at_period_end: false,
        provider: 'stripe',
        provider_ref: 'cus_1',
        updated_at: new Date(NOW * 1000).toISOString(),
      },
    ])
  })

  it('records the yearly plan, a trial, a cancelling one, and a period kept on the subscription (older API)', async () => {
    const yearly = setup({
      stripe: stripeWith(
        subscription({
          items: { data: [{ current_period_end: END, price: { id: YEARLY } }] },
        }),
      ),
    })
    await handle(hook(event('customer.subscription.updated')), yearly.deps)
    expect(yearly.written[0]!.plan).toBe('plus_yearly')

    const trial = setup({
      stripe: stripeWith(subscription({ status: 'trialing' })),
    })
    await handle(hook(event('customer.subscription.updated')), trial.deps)
    expect(trial.written[0]!.status).toBe('trialing')

    const leaving = setup({
      stripe: stripeWith(subscription({ cancel_at_period_end: true })),
    })
    await handle(hook(event('customer.subscription.updated')), leaving.deps)
    expect(leaving.written[0]).toMatchObject({
      status: 'active',
      cancel_at_period_end: true,
    })

    const older = setup({
      stripe: stripeWith(
        subscription({
          current_period_end: END,
          items: { data: [{ price: { id: MONTHLY } }] },
        }),
      ),
    })
    await handle(hook(event('customer.subscription.updated')), older.deps)
    expect(older.written[0]!.current_period_end).toBe(
      new Date(END * 1000).toISOString(),
    )
  })

  it('records the end of a subscription as expired', async () => {
    const t = setup({
      stripe: stripeWith(subscription({ status: 'canceled' })),
    })
    const r = await handle(hook(event('customer.subscription.deleted')), t.deps)
    expect(r.status).toBe(200)
    expect(t.written[0]!.status).toBe('expired')
  })

  it('applies a late event by what Stripe holds now, so the order of events does not matter', async () => {
    const t = setup({
      stripe: stripeWith(subscription({ status: 'canceled' })),
    })
    // an old "created" arriving after the deletion still records what is true now
    await handle(hook(event('customer.subscription.created')), t.deps)
    expect(t.written[0]!.status).toBe('expired')
  })

  it.each([
    [
      'a payment that has not happened yet',
      subscription({ status: 'incomplete' }),
    ],
    ['a subscription of no grown-up of ours', subscription({ metadata: {} })],
    [
      'a price this project does not know',
      subscription({
        items: {
          data: [{ current_period_end: END, price: { id: 'price_other' } }],
        },
      }),
    ],
    [
      'no end of period',
      subscription({ items: { data: [{ price: { id: MONTHLY } }] } }),
    ],
  ])(
    'records nothing for %s, and does not ask Stripe to try again',
    async (_, sub) => {
      const t = setup({ stripe: stripeWith(sub) })
      const r = await handle(
        hook(event('customer.subscription.created')),
        t.deps,
      )
      expect(r.status).toBe(200)
      expect(t.written).toEqual([])
    },
  )

  it.each([
    'checkout.session.completed',
    'invoice.paid',
    'customer.created',
    'payment_intent.succeeded',
  ])('leaves %s alone, with no call to Stripe', async (type) => {
    const t = setup()
    const r = await handle(hook(event(type)), t.deps)
    expect(r.status).toBe(200)
    expect(t.calls).toEqual([])
    expect(t.written).toEqual([])
  })

  it('does not ask Stripe about an id that is not a subscription id', async () => {
    const t = setup()
    const r = await handle(
      hook(event('customer.subscription.updated', '../customers/cus_1')),
      t.deps,
    )
    expect(r.status).toBe(200)
    expect(t.calls).toEqual([])
  })

  it('asks Stripe to send it again when the record cannot be written or Stripe cannot be read', async () => {
    const down = setup({
      stripe: stripeWith(subscription()),
      upsertError: true,
    })
    expect(
      (await handle(hook(event('customer.subscription.updated')), down.deps))
        .status,
    ).toBe(500)
    const stripeDown = setup({ stripe: () => ({ status: 500, body: {} }) })
    expect(
      (
        await handle(
          hook(event('customer.subscription.updated')),
          stripeDown.deps,
        )
      ).status,
    ).toBe(500)
    const noSecret = setup({ env: { STRIPE_WEBHOOK_SECRET: undefined } })
    expect(
      (
        await handle(
          hook(event('customer.subscription.updated')),
          noSecret.deps,
        )
      ).status,
    ).toBe(500)
  })

  it('logs and answers without any key, signature or card detail', async () => {
    const t = setup({ stripe: stripeWith(subscription()), upsertError: true })
    const r = await handle(hook(event('customer.subscription.updated')), t.deps)
    const said = (await r.text()) + t.logs.join('\n')
    for (const secret of [SK, WHSEC, SERVICE, ANON])
      expect(said).not.toContain(secret)
  })
})

// D-083: regional prices. What a tier costs is set in Stripe; the function only chooses the price id.
describe('regional prices', () => {
  const LOW_M = 'price_monthly_lower'
  const LOW_Y = 'price_yearly_lower'
  const tiered = {
    STRIPE_PRICE_PLUS_MONTHLY_LOWER: LOW_M,
    STRIPE_PRICE_PLUS_YEARLY_LOWER: LOW_Y,
  }
  const from = (
    route: string,
    body: unknown,
    headers: Record<string, string> = {},
  ) => post(route, body, { Authorization: TOKEN, ...headers })
  const priced = (c: Call) => {
    const id = decodeURIComponent(c.url.split('/prices/')[1] ?? '')
    const amounts: Record<string, number> = {
      [MONTHLY]: 499,
      [YEARLY]: 3999,
      [LOW_M]: 199,
      [LOW_Y]: 1499,
    }
    return { status: 200, body: { unit_amount: amounts[id], currency: 'usd' } }
  }

  it('tells the countries of the lower tier from the others', () => {
    expect(tierOf('IN')).toBe('lower')
    expect(tierOf('BR')).toBe('lower')
    expect(tierOf('DE')).toBe('standard')
    expect(tierOf('US')).toBe('standard')
    expect(tierOf(null)).toBe('standard')
    expect(tierOf('ZZ')).toBe('standard')
    expect(tierOf('in')).toBe('standard') // codes are made upper case before they are asked about
  })

  it('believes the platform’s header before the caller’s hint, and ignores a hint that is not a country', () => {
    const t = setup()
    const withHeader = (h: Record<string, string>) =>
      new Request('https://f.example/', { method: 'POST', headers: h })
    expect(countryOf(withHeader({ 'cf-ipcountry': 'in' }), t.deps, 'DE')).toBe(
      'IN',
    )
    expect(countryOf(withHeader({}), t.deps, 'br')).toBe('BR')
    for (const bad of ['India', 'I', '1N', '', 42, null, undefined, {}])
      expect(countryOf(withHeader({}), t.deps, bad)).toBeNull()
    for (const bad of ['XXX', '', 'T'])
      expect(
        countryOf(withHeader({ 'cf-ipcountry': bad }), t.deps, null),
      ).toBeNull()
  })

  it('takes the country from the header the settings name', () => {
    const t = setup({ env: { COUNTRY_HEADER: 'x-country' } })
    const r = new Request('https://f.example/', {
      method: 'POST',
      headers: { 'x-country': 'IN', 'cf-ipcountry': 'DE' },
    })
    expect(countryOf(r, t.deps, null)).toBe('IN')
  })

  it('uses the price of the tier, and the standard one where the tier has none', () => {
    const t = setup({ env: tiered })
    expect(priceFor(t.deps, 'plus_monthly', 'lower')).toBe(LOW_M)
    expect(priceFor(t.deps, 'plus_yearly', 'lower')).toBe(LOW_Y)
    expect(priceFor(t.deps, 'plus_monthly', 'standard')).toBe(MONTHLY)
    const bare = setup()
    expect(priceFor(bare.deps, 'plus_monthly', 'lower')).toBe(MONTHLY)
    const none = setup({ env: { STRIPE_PRICE_PLUS_MONTHLY: undefined } })
    expect(priceFor(none.deps, 'plus_monthly', 'standard')).toBeNull()
  })

  it.each([
    ['a header of the lower tier', { 'cf-ipcountry': 'IN' }, undefined, LOW_M],
    [
      'a header of the standard tier',
      { 'cf-ipcountry': 'DE' },
      undefined,
      MONTHLY,
    ],
    [
      'a header over a hint that says otherwise',
      { 'cf-ipcountry': 'DE' },
      'IN',
      MONTHLY,
    ],
    ['no header and a hint of the lower tier', {}, 'IN', LOW_M],
    ['no header and no hint', {}, undefined, MONTHLY],
    ['no header and a hint that is not a country', {}, 'free', MONTHLY],
  ])('checkout: %s', async (_, headers, hint, expected) => {
    const t = setup({ env: tiered })
    const r = await handle(
      from('checkout', { plan: 'plus_monthly', country: hint }, headers),
      t.deps,
    )
    expect(r.status).toBe(200)
    expect(t.calls[0]!.body!.get('line_items[0][price]')).toBe(expected)
  })

  it('checkout: the yearly plan of the lower tier, and the standard price where the tier has no price set', async () => {
    const t = setup({ env: tiered })
    await handle(
      from('checkout', { plan: 'plus_yearly' }, { 'cf-ipcountry': 'NG' }),
      t.deps,
    )
    expect(t.calls[0]!.body!.get('line_items[0][price]')).toBe(LOW_Y)
    const u = setup()
    await handle(
      from('checkout', { plan: 'plus_yearly' }, { 'cf-ipcountry': 'NG' }),
      u.deps,
    )
    expect(u.calls[0]!.body!.get('line_items[0][price]')).toBe(YEARLY)
  })

  it('says what each plan costs this grown-up, from Stripe’s own prices', async () => {
    const t = setup({ env: tiered, stripe: priced })
    const r = await handle(from('prices', { country: 'IN' }), t.deps)
    expect(r.status).toBe(200)
    expect(await read(r)).toEqual({
      tier: 'lower',
      plans: [
        { id: 'plus_monthly', amount: 199, currency: 'usd' },
        { id: 'plus_yearly', amount: 1499, currency: 'usd' },
      ],
    })
    expect(t.calls.map((c) => [c.method, c.url])).toEqual([
      ['GET', `https://api.stripe.com/v1/prices/${LOW_M}`],
      ['GET', `https://api.stripe.com/v1/prices/${LOW_Y}`],
    ])
    const standard = setup({ env: tiered, stripe: priced })
    const s = await read(
      await handle(from('prices', {}, { 'cf-ipcountry': 'DE' }), standard.deps),
    )
    expect(s.tier).toBe('standard')
    expect(s.plans.map((p: { amount: number }) => p.amount)).toEqual([
      499, 3999,
    ])
  })

  it('shows what checkout charges: the same inputs give the same tier', async () => {
    const t = setup({ env: tiered, stripe: priced })
    const shown = await read(
      await handle(from('prices', { country: 'KE' }), t.deps),
    )
    const u = setup({ env: tiered })
    await handle(
      from('checkout', { plan: 'plus_monthly', country: 'KE' }),
      u.deps,
    )
    expect(shown.tier).toBe('lower')
    expect(u.calls[0]!.body!.get('line_items[0][price]')).toBe(LOW_M)
  })

  it('needs a signed-in grown-up for prices, and asks Stripe for nothing otherwise', async () => {
    const t = setup({ env: tiered, stripe: priced })
    const r = await handle(post('prices', {}, {}), t.deps)
    expect(r.status).toBe(401)
    expect(t.calls).toEqual([])
  })

  it('fails closed when Stripe cannot say a price, without saying why', async () => {
    const t = setup({
      stripe: () => ({
        status: 404,
        body: { error: { message: 'No such price' } },
      }),
    })
    const r = await handle(from('prices', {}), t.deps)
    expect(r.status).toBe(502)
    expect(await read(r)).toEqual({ error: 'Could not start' })
    const bad = setup({
      stripe: () => ({ status: 200, body: { unit_amount: 'free' } }),
    })
    expect((await handle(from('prices', {}), bad.deps)).status).toBe(502)
    const missing = setup({
      env: { STRIPE_PRICE_PLUS_YEARLY: undefined },
      stripe: priced,
    })
    expect((await handle(from('prices', {}), missing.deps)).status).toBe(500)
  })

  it('records a subscription at a lower-tier price as the same plan', async () => {
    const lowerSub = subscription({
      items: { data: [{ current_period_end: END, price: { id: LOW_Y } }] },
    })
    const t = setup({
      env: tiered,
      stripe: () => ({ status: 200, body: lowerSub }),
    })
    await handle(hook(event('customer.subscription.created')), t.deps)
    expect(t.written[0]).toMatchObject({
      plan: 'plus_yearly',
      status: 'active',
    })
  })

  it('logs and answers without the country', async () => {
    const t = setup({ env: tiered, stripe: priced })
    const r = await handle(
      from('prices', { country: 'IN' }, { 'cf-ipcountry': 'IN' }),
      t.deps,
    )
    expect(
      t.logs.join('\n') + (await r.text()).replace(/"tier":"lower"/, ''),
    ).not.toMatch(/\bIN\b/)
  })
})
