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
  updates: Array<{ password?: string; current_password?: string }>
  password: string
  /** access tokens the server issued and has not revoked */
  live: Set<string>
  issue: (expiresInSeconds?: number) => string
}

const nowSeconds = () => Math.floor(Date.now() / 1000)

/**
 * Minimal GoTrue stand-in. Like the real server, /user accepts only a token it issued that is neither
 * expired nor revoked, and /logout revokes the tokens. Everything else answers 204.
 */
async function simulateAuth(page: Page): Promise<Sim> {
  let issued = 0
  const expiry = new Map<string, number>()
  const sim: Sim = {
    recoverBodies: [],
    updates: [],
    password: OLD,
    live: new Set(),
    issue: (expiresInSeconds = 3600) => {
      const exp = nowSeconds() + expiresInSeconds
      const token = jwt({ sub: USER.id, exp, n: ++issued })
      sim.live.add(token)
      expiry.set(token, exp)
      return token
    },
  }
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
          code: 400,
          error_code: 'invalid_credentials',
          msg: 'Invalid login credentials',
        })
      return json(200, {
        access_token: sim.issue(),
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: nowSeconds() + 3600,
        refresh_token: 'r',
        user: USER,
      })
    }
    if (url.includes('/logout')) {
      sim.live.clear()
      return route.fulfill({ status: 204, body: '' })
    }
    if (url.includes('/user')) {
      const header = (await req.headerValue('authorization')) ?? ''
      const token = header.replace(/^Bearer /, '')
      if (!sim.live.has(token) || (expiry.get(token) ?? 0) <= nowSeconds())
        return json(403, {
          code: 403,
          error_code: 'bad_jwt',
          msg: 'invalid JWT',
        })
      if (req.method() === 'PUT') {
        const body = req.postDataJSON() as {
          password?: string
          current_password?: string
        }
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

const hashFor = (token: string, expiresIn = 3600) =>
  `#access_token=${token}&expires_at=${nowSeconds() + expiresIn}&expires_in=${expiresIn}&refresh_token=r&token_type=bearer&type=recovery`
const recoveryHash = (sim: Sim) => hashFor(sim.issue())
/** A well-formed, unexpired token that the server never issued. */
const forgedHash = () =>
  hashFor(jwt({ sub: USER.id, exp: nowSeconds() + 3600, forged: true }))
const expiredHash = (sim: Sim) => hashFor(sim.issue(-60), -60)

/** Client-side navigation, as a link inside the app would do it (same document). */
const navigateInApp = (page: Page, path: string) =>
  page.evaluate((to) => {
    window.history.pushState({}, '', to)
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }))
  }, path)

/** Opens a link in a fresh document, so the auth client reads it as an email link. */
async function openFresh(page: Page, path: string) {
  await page.goto('/en')
  await page.goto(path)
}

async function expectNoResetForm(page: Page) {
  await expect(page.getByTestId('reset-invalid')).toBeVisible()
  await expect(page.getByTestId('new-password-input')).toHaveCount(0)
}

async function signInAs(page: Page, password: string) {
  await page.goto('/parent')
  await page.getByTestId('email-input').fill(USER.email)
  await page.getByTestId('password-input').fill(password)
  await page.getByTestId('auth-submit').click()
  await expect(page.getByTestId('parent-area')).toBeVisible()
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
  await page.goto(`/parent/reset${recoveryHash(sim)}`)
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

test('browser Back after signing out does not restore the reset form (same document)', async ({
  page,
}) => {
  const sim = await simulateAuth(page)
  await page.goto(`/parent/reset${recoveryHash(sim)}`)
  await expect(page.getByTestId('new-password-input')).toBeVisible()
  await navigateInApp(page, '/parent') // abandoned without saving
  await page.getByTestId('sign-out').click()
  await expect(page.getByTestId('sign-in')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/parent\/reset/)
  await expectNoResetForm(page)
  await page.goBack() // the history entry that still carries the link token
  await expectNoResetForm(page)
  await page.reload() // the server revoked that token at sign-out
  await expectNoResetForm(page)
  expect(sim.updates).toHaveLength(0)
})

test('browser Back after signing out does not restore the reset form (new document)', async ({
  page,
}) => {
  const sim = await simulateAuth(page)
  const link = `/parent/reset${recoveryHash(sim)}`
  await page.goto(link)
  await expect(page.getByTestId('new-password-input')).toBeVisible()
  await page.goto('/parent')
  await page.getByTestId('sign-out').click()
  await expect(page.getByTestId('sign-in')).toBeVisible()
  await page.goBack()
  await expect(page).toHaveURL(/\/parent\/reset/)
  await expectNoResetForm(page)
  await openFresh(page, link) // reopening the used link after sign-out
  await expectNoResetForm(page)
  expect(sim.updates).toHaveLength(0)
})

test('forged and expired recovery tokens open no form and change nothing', async ({
  page,
}) => {
  const sim = await simulateAuth(page)
  for (const hash of [forgedHash(), expiredHash(sim)]) {
    await openFresh(page, `/parent/reset${hash}`)
    await expectNoResetForm(page)
  }
  expect(sim.updates).toHaveLength(0)
})

test('an ordinary signed-in session gets no reset form, even with a bad recovery link', async ({
  page,
}) => {
  const sim = await simulateAuth(page)
  await signInAs(page, OLD)
  for (const hash of ['', forgedHash(), expiredHash(sim)]) {
    await openFresh(page, `/parent/reset${hash}`)
    await expectNoResetForm(page)
  }
  await page.getByRole('link').click()
  await expect(page.getByTestId('parent-area')).toBeVisible()
  expect(sim.updates).toHaveLength(0)
})

test('recovery does not outlive a reload: a new link is needed', async ({
  page,
}) => {
  const sim = await simulateAuth(page)
  await page.goto(`/parent/reset${recoveryHash(sim)}`)
  await expect(page.getByTestId('new-password-input')).toBeVisible()
  await openFresh(page, '/parent/reset')
  await expectNoResetForm(page)
  await openFresh(page, `/parent/reset${recoveryHash(sim)}`)
  await expect(page.getByTestId('new-password-input')).toBeVisible()
})

// ACC-7: the ordinary, signed-in password change.
test('changing the password while signed in requires the current password', async ({
  page,
}) => {
  const sim = await simulateAuth(page)
  await signInAs(page, OLD)
  const submit = page.getByTestId('change-password-submit')
  const error = page.getByTestId('change-password-error')

  await page.getByTestId('change-new-input').fill(NEW)
  await page.getByTestId('change-current-input').fill('not-my-password')
  await submit.click()
  await expect(error).toHaveText('The current password is not correct.')
  expect(sim.updates).toHaveLength(0)

  await page.getByTestId('change-current-input').fill(OLD)
  await page.getByTestId('change-new-input').fill('short')
  await submit.click()
  await expect(error).toHaveText('Password must be at least 8 characters.')
  expect(sim.updates).toHaveLength(0)

  await page.getByTestId('change-new-input').fill(NEW)
  await submit.click()
  await expect(page.getByTestId('change-password-done')).toBeVisible()
  expect(sim.updates).toEqual([
    expect.objectContaining({ password: NEW, current_password: OLD }),
  ])
  await expect(page.getByTestId('change-current-input')).toHaveValue('')
  await expect(page.getByTestId('change-new-input')).toHaveValue('')

  await page.getByTestId('sign-out').click()
  await signInAs(page, NEW)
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
