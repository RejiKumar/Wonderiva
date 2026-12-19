import { expect, type Page } from '@playwright/test'

/** Fake local Supabase session (design D10) — used by screenshot + audit specs. */
export function jwt(payload: Record<string, unknown>): string {
  const encode = (value: unknown) =>
    Buffer.from(JSON.stringify(value)).toString('base64url')
  return `${encode({ alg: 'none', typ: 'JWT' })}.${encode(payload)}.sig`
}

export async function signIn(page: Page): Promise<void> {
  const now = Math.floor(Date.now() / 1000)
  const user = {
    id: 'parent-1',
    email: 'parent@example.com',
    aud: 'authenticated',
    role: 'authenticated',
    app_metadata: {},
    user_metadata: {},
    created_at: new Date().toISOString(),
  }

  await page.route('**/auth/v1/**', (route) => {
    const url = route.request().url()
    if (url.includes('/token')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: jwt({ sub: 'parent-1', exp: now + 3600 }),
          token_type: 'bearer',
          expires_in: 3600,
          expires_at: now + 3600,
          refresh_token: 'fake-refresh',
          user,
        }),
      })
    }
    if (url.includes('/user')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(user),
      })
    }
    return route.fulfill({ status: 204, body: '' })
  })

  await page.route('**/rest/v1/children**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        {
          id: 'c1',
          parent_id: 'parent-1',
          nickname: 'Mila',
          age_range: '4-5',
          created_at: '2026-10-07T00:00:00.000Z',
        },
      ]),
    }),
  )

  // Every account has a `parents` row (ACC-8): a new one, with no chosen language. Registered on the
  // context, so a spec's own page route takes precedence.
  await page.context().route('**/rest/v1/parents**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify([
        { id: 'parent-1', language: 'en', language_selected_at: null },
      ]),
    }),
  )

  await page.goto('/parent')
  await page.getByTestId('email-input').fill('parent@example.com')
  await page.getByTestId('password-input').fill('correct-horse-1')
  await page.getByTestId('auth-submit').click()
  await expect(page.getByTestId('parent-area')).toBeVisible()
}

/**
 * A device that has a current (test) subscription, from its first page on. For specs about something else that walk
 * every item: the premium items are shut without one (SUB-2).
 */
export async function subscribed(page: Page): Promise<void> {
  await page.addInitScript(() =>
    window.localStorage.setItem(
      'wonderiva.subscription',
      JSON.stringify({
        plan: 'plus_yearly',
        status: 'active',
        currentPeriodEnd: new Date(Date.now() + 300 * 864e5).toISOString(),
        cancelAtPeriodEnd: false,
        provider: 'test',
      }),
    ),
  )
}
