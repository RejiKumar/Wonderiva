import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test, type Page } from '@playwright/test'
import { jwt } from './helpers'

/**
 * ACC-1..ACC-6 account lifecycle against a SIMULATED auth server (Playwright route mocks).
 * This verifies the app's behaviour and its requests; it does NOT verify Supabase email delivery,
 * token issuance, redirect allow-lists or rate limits. Those are staging-only (see execution-controller.md).
 */
const outDir = join(process.cwd(), 'screenshots', 'recovery')
test.beforeAll(() => mkdirSync(outDir, { recursive: true }))

const USER = {
  id: 'parent-1',
  email: 'parent@example.com',
  aud: 'authenticated',
  role: 'authenticated',
  app_metadata: {},
  user_metadata: {},
  created_at: '2026-11-26T00:00:00.000Z',
}
const OLD = 'old-password-1'
const NEW = 'brand-new-password-1'

interface Sim {
  recoverBodies: Array<{ email?: string; url: string }>
  updates: Array<{ password?: string }>
  password: string
}

/** Minimal GoTrue stand-in: /recover, /user (GET+PUT), /token (password grant), everything else 204. */
async function simulateAuth(page: Page): Promise<Sim> {
  const sim: Sim = { recoverBodies: [], updates: [], password: OLD }
  await page.route('**/auth/v1/**', async (route) => {
    const req = route.request()
    const url = req.url()
    const json = (status: number, body: unknown) =>
      route.fulfill({
        status,
        contentType: 'application/json',
        body: JSON.stringify(body),
      })
    if (url.includes('/recover')) {
      sim.recoverBodies.push({
        email: (req.postDataJSON() as { email?: string }).email,
        url,
      })
      return json(200, {}) // identical for existing and unknown accounts (non-enumerating)
    }
    if (url.includes('/token')) {
      const body = req.postDataJSON() as { password?: string }
      if (body.password !== sim.password)
        return json(400, {
          error: 'invalid_grant',
          error_description: 'Invalid login credentials',
        })
      const now = Math.floor(Date.now() / 1000)
      return json(200, {
        access_token: jwt({ sub: USER.id, exp: now + 3600 }),
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: now + 3600,
        refresh_token: 'r',
        user: USER,
      })
    }
    if (url.includes('/user')) {
      if (req.method() === 'PUT') {
        const body = req.postDataJSON() as { password?: string }
        sim.updates.push(body)
        if (body.password) sim.password = body.password
        return json(200, USER)
      }
      return json(200, USER)
    }
    return route.fulfill({ status: 204, body: '' })
  })
  await page.route('**/rest/v1/**', (r) =>
    r.fulfill({ status: 200, contentType: 'application/json', body: '[]' }),
  )
  return sim
}

const recoveryHash = () => {
  const now = Math.floor(Date.now() / 1000)
  return `#access_token=${jwt({ sub: USER.id, exp: now + 3600 })}&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery`
}

test('forgot-password request is non-enumerating and points the link at /parent/reset', async ({
  page,
}) => {
  const sim = await simulateAuth(page)
  const notices: string[] = []
  for (const email of ['parent@example.com', 'nobody-here@example.com']) {
    await page.goto('/parent')
    await page.getByTestId('auth-forgot').click()
    await expect(page.getByTestId('password-input')).toHaveCount(0)
    await page.getByTestId('email-input').fill(email)
    await page.getByTestId('auth-submit').click()
    const notice = page.getByTestId('auth-notice')
    await expect(notice).toBeVisible()
    notices.push((await notice.textContent()) ?? '')
  }
  expect(notices[0]).toBe(notices[1]) // same words either way
  expect(notices[0]).toMatch(/if an account exists/i)
  expect(sim.recoverBodies.map((b) => b.email)).toEqual([
    'parent@example.com',
    'nobody-here@example.com',
  ])
  for (const b of sim.recoverBodies)
    expect(decodeURIComponent(b.url)).toContain('/parent/reset')
})

test('recovery link: new password is validated, saved, and works for the next login; the old one does not', async ({
  page,
}) => {
  const sim = await simulateAuth(page)
  await page.goto(`/parent/reset${recoveryHash()}`)
  await expect(page.getByTestId('new-password-input')).toBeVisible()

  await page.getByTestId('new-password-input').fill('short')
  await page.getByTestId('reset-submit').click()
  await expect(page.getByTestId('reset-error')).toBeVisible()
  expect(sim.updates).toHaveLength(0) // rejected locally, nothing sent

  await page.getByTestId('new-password-input').fill(NEW)
  await page.getByTestId('reset-submit').click()
  await expect(page.getByTestId('reset-done')).toBeVisible()
  expect(sim.updates).toHaveLength(1)
  expect(sim.updates[0]).toMatchObject({ password: NEW })

  // Fresh visit, signed out: the NEW password signs in, the OLD one is refused.
  await page.evaluate(() => localStorage.clear())
  await page.goto('/parent')
  await page.getByTestId('email-input').fill(USER.email)
  await page.getByTestId('password-input').fill(OLD)
  await page.getByTestId('auth-submit').click()
  await expect(page.getByTestId('auth-error')).toBeVisible()
  await page.getByTestId('password-input').fill(NEW)
  await page.getByTestId('auth-submit').click()
  await expect(page.getByTestId('parent-area')).toBeVisible()
})

test('expired, invalid or missing recovery links are reported and offer no form', async ({
  page,
}) => {
  await simulateAuth(page)
  for (const hash of [
    '',
    '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
  ]) {
    await page.goto('/parent/reset' + hash)
    await expect(page.getByTestId('reset-invalid')).toBeVisible()
    await expect(page.getByTestId('new-password-input')).toHaveCount(0)
  }
})

// ACC-6 / I18N: every language shows its own words (not English fallback) on the recovery screens.
const locales = ['en', 'ta', 'ml', 'hi', 'ar', 'es', 'fr', 'ja', 'zh']
const text = (lang: string) =>
  JSON.parse(
    readFileSync(
      join(process.cwd(), 'src/i18n/locales', lang, 'common.json'),
      'utf8',
    ),
  ).auth as Record<string, unknown> & { err: Record<string, string> }
const en = text('en')

for (const lang of locales)
  for (const vp of [
    { name: 'mobile', width: 360, height: 740 },
    { name: 'desktop', width: 1280, height: 800 },
  ])
    test(`recovery screens are localized: ${lang} @ ${vp.name}`, async ({
      browser,
    }) => {
      const ctx = await browser.newContext({
        locale: lang,
        viewport: { width: vp.width, height: vp.height },
      })
      const page = await ctx.newPage()
      await simulateAuth(page)
      const t = text(lang)
      await page.goto('/parent')
      await page.getByTestId('auth-forgot').click()
      await expect(
        page.getByRole('heading', { name: t.resetTitle as string }),
      ).toBeVisible()
      if (lang !== 'en') expect(t.resetTitle).not.toBe(en.resetTitle)
      await expect(page.locator('html')).toHaveAttribute(
        'dir',
        lang === 'ar' ? 'rtl' : 'ltr',
      )
      // localized validation error (no English leaking through)
      await page.getByTestId('email-input').fill('x')
      await page
        .getByTestId('auth-submit')
        .evaluate((b) => ((b as HTMLButtonElement).form!.noValidate = true))
      await page.getByTestId('auth-submit').click()
      await expect(page.getByTestId('auth-error')).toHaveText(
        t.err.emailInvalid!,
      )
      // reset-link page
      await page.goto('/parent/reset')
      await expect(page.getByTestId('reset-invalid')).toHaveText(
        t.resetInvalid as string,
      )
      expect(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth >
            document.documentElement.clientWidth,
        ),
      ).toBe(false)
      if (['ar', 'ta', 'en'].includes(lang)) {
        await page.goto('/parent')
        await page.getByTestId('auth-forgot').click()
        await page.screenshot({
          path: join(outDir, `forgot-${lang}-${vp.name}.png`),
          fullPage: true,
        })
      }
      await ctx.close()
    })
