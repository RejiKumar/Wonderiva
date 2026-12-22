import { describe, expect, it } from 'vitest'
// @ts-expect-error plain script, no declarations
import { run, testKeyOnly } from '../../../scripts/stripe-test-setup.mjs'

// D-082: the one-command setup of the Stripe test account. Run against a stand-in Stripe; nothing reaches the network.
const KEY = 'sk_test_inventedKey123'

interface Call {
  method: string
  path: string
  body: URLSearchParams | null
}
function stripe(
  existing: { prices?: Record<string, unknown>[]; product?: boolean } = {},
) {
  const calls: Call[] = []
  const fetch = async (url: string, init: RequestInit) => {
    const path = url.replace('https://api.stripe.com/v1', '')
    const method = init.method ?? 'GET'
    calls.push({
      method,
      path,
      body: init.body ? new URLSearchParams(String(init.body)) : null,
    })
    let body: unknown = {}
    if (method === 'GET' && path.startsWith('/products/search'))
      body = { data: existing.product ? [{ id: 'prod_1' }] : [] }
    else if (method === 'GET' && path.startsWith('/prices')) {
      const key = /lookup_keys\[\]=(\w+)/.exec(path)![1]
      body = {
        data: (existing.prices ?? []).filter((p) => p.lookup_key === key),
      }
    } else if (path === '/products') body = { id: 'prod_new' }
    else if (path === '/prices')
      body = {
        id: `price_${new URLSearchParams(String(init.body)).get('lookup_key')}`,
      }
    else if (path === '/billing_portal/configurations') body = { id: 'bpc_1' }
    return new Response(JSON.stringify(body), { status: 200 })
  }
  return { calls, fetch: fetch as unknown as typeof globalThis.fetch }
}
const writes = (calls: Call[]) => calls.filter((c) => c.method === 'POST')

describe('which keys are accepted', () => {
  it.each([
    [KEY, true],
    ['rk_test_abc123', true],
    ['sk_live_abc123', false],
    ['rk_live_abc123', false],
    ['pk_test_abc123', false],
    ['sk_test_', false],
    ['sk_test_abc 123', false],
    ['', false],
    [undefined, false],
  ])('%s → %s', (key, ok) => expect(testKeyOnly(key)).toBe(ok))
})

describe('the setup', () => {
  it('refuses a live key before asking Stripe anything', async () => {
    const s = stripe()
    await expect(
      run({ key: 'sk_live_abc', fetch: s.fetch, say: () => {} }),
    ).rejects.toThrow(/TEST key/)
    expect(s.calls).toEqual([])
  })

  it('makes nothing without --apply, and says what it would make', async () => {
    const s = stripe()
    const said: string[] = []
    await run({ key: KEY, fetch: s.fetch, say: (l: string) => said.push(l) })
    expect(writes(s.calls)).toEqual([])
    expect(said.join('\n')).toContain('Nothing was made')
    expect(said.join('\n')).toContain(
      'would make a price of 499 usd each month',
    )
  })

  it('makes the product, both prices and the portal, and prints the two price ids', async () => {
    const s = stripe()
    const said: string[] = []
    const ids = await run({
      key: KEY,
      fetch: s.fetch,
      apply: true,
      say: (l: string) => said.push(l),
    })
    expect(writes(s.calls).map((c) => c.path)).toEqual([
      '/products',
      '/prices',
      '/prices',
      '/prices',
      '/prices',
      '/billing_portal/configurations',
    ])
    const prices = writes(s.calls).filter((c) => c.path === '/prices')
    expect(prices[0]!.body!.get('recurring[interval]')).toBe('month')
    expect(prices[0]!.body!.get('unit_amount')).toBe('499')
    expect(prices[1]!.body!.get('recurring[interval]')).toBe('year')
    expect(prices[1]!.body!.get('unit_amount')).toBe('3999')
    expect(prices[2]!.body!.get('unit_amount')).toBe('199')
    expect(prices[2]!.body!.get('lookup_key')).toBe('wonder_plus_monthly_lower')
    expect(prices[3]!.body!.get('unit_amount')).toBe('1499')
    expect(ids).toEqual({
      wonder_plus_monthly: 'price_wonder_plus_monthly',
      wonder_plus_yearly: 'price_wonder_plus_yearly',
      wonder_plus_monthly_lower: 'price_wonder_plus_monthly_lower',
      wonder_plus_yearly_lower: 'price_wonder_plus_yearly_lower',
    })
    expect(said.join('\n')).toContain(
      'STRIPE_PRICE_PLUS_MONTHLY=price_wonder_plus_monthly\n',
    )
    expect(said.join('\n')).toContain(
      'STRIPE_PRICE_PLUS_YEARLY_LOWER=price_wonder_plus_yearly_lower',
    )
    expect(said.join('\n')).not.toContain(KEY)
  })

  it('does not make a price twice', async () => {
    const s = stripe({
      product: true,
      prices: [
        {
          id: 'price_m',
          lookup_key: 'wonder_plus_monthly',
          unit_amount: 499,
          currency: 'usd',
        },
        {
          id: 'price_y',
          lookup_key: 'wonder_plus_yearly',
          unit_amount: 3999,
          currency: 'usd',
        },
        {
          id: 'price_ml',
          lookup_key: 'wonder_plus_monthly_lower',
          unit_amount: 199,
          currency: 'usd',
        },
        {
          id: 'price_yl',
          lookup_key: 'wonder_plus_yearly_lower',
          unit_amount: 1499,
          currency: 'usd',
        },
      ],
    })
    const ids = await run({
      key: KEY,
      fetch: s.fetch,
      apply: true,
      say: () => {},
    })
    expect(ids).toEqual({
      wonder_plus_monthly: 'price_m',
      wonder_plus_yearly: 'price_y',
      wonder_plus_monthly_lower: 'price_ml',
      wonder_plus_yearly_lower: 'price_yl',
    })
    expect(writes(s.calls).map((c) => c.path)).toEqual([
      '/billing_portal/configurations',
    ])
  })

  it('makes a new price when the amount changed, and moves the lookup key to it', async () => {
    const s = stripe({
      product: true,
      prices: [
        {
          id: 'price_m',
          lookup_key: 'wonder_plus_monthly',
          unit_amount: 499,
          currency: 'usd',
        },
      ],
    })
    await run({
      key: KEY,
      fetch: s.fetch,
      apply: true,
      monthly: '699',
      say: () => {},
    })
    const made = writes(s.calls).find(
      (c) =>
        c.path === '/prices' &&
        c.body!.get('lookup_key') === 'wonder_plus_monthly',
    )
    expect(made!.body!.get('unit_amount')).toBe('699')
    expect(made!.body!.get('transfer_lookup_key')).toBe('true')
  })

  it.each(['0', '-5', '4.99', 'free'])(
    'refuses the amount %s',
    async (amount) => {
      const s = stripe()
      await expect(
        run({
          key: KEY,
          fetch: s.fetch,
          apply: true,
          monthly: amount,
          say: () => {},
        }),
      ).rejects.toThrow(/whole number of cents/)
      expect(writes(s.calls)).toEqual([])
    },
  )

  it('reports a refusal by Stripe without the key', async () => {
    const fetch = async () =>
      new Response(
        JSON.stringify({ error: { message: 'Invalid API Key provided' } }),
        { status: 401 },
      )
    const error = await run({
      key: KEY,
      fetch: fetch as unknown as typeof globalThis.fetch,
      say: () => {},
    }).catch((e: Error) => e)
    expect((error as Error).message).toContain('Invalid API Key')
    expect((error as Error).message).not.toContain(KEY)
  })
})

describe('the lower regional tier (D-083)', () => {
  it('makes the lower prices at the amounts given, in the same currency', async () => {
    const s = stripe()
    await run({
      key: KEY,
      fetch: s.fetch,
      apply: true,
      lowerMonthly: '149',
      lowerYearly: '999',
      say: () => {},
    })
    const made = (key: string) =>
      writes(s.calls).find(
        (c) => c.path === '/prices' && c.body!.get('lookup_key') === key,
      )!.body!
    expect(made('wonder_plus_monthly_lower').get('unit_amount')).toBe('149')
    expect(made('wonder_plus_yearly_lower').get('unit_amount')).toBe('999')
    expect(made('wonder_plus_monthly_lower').get('currency')).toBe('usd')
  })

  it.each(['0', '1.5', 'cheap'])(
    'refuses the lower amount %s before making anything',
    async (amount) => {
      const s = stripe()
      await expect(
        run({
          key: KEY,
          fetch: s.fetch,
          apply: true,
          lowerYearly: amount,
          say: () => {},
        }),
      ).rejects.toThrow(/whole number of cents/)
      expect(writes(s.calls)).toEqual([])
    },
  )
})
