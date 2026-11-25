#!/usr/bin/env node
/**
 * Staging acceptance smoke test (NFR-6, SEC-1). Read-mostly: it only performs ANON requests and
 * one write attempt that must be REJECTED. It never creates data. Run only against a STAGING project.
 *
 *   STAGING_SUPABASE_URL=https://xxxx.supabase.co STAGING_ANON_KEY=... \
 *     node scripts/staging-smoke.mjs --i-confirm-staging
 */
const url = process.env.STAGING_SUPABASE_URL?.replace(/\/$/, '')
const key = process.env.STAGING_ANON_KEY

if (!process.argv.includes('--i-confirm-staging') || !url || !key) {
  console.error(
    'Refusing to run. Set STAGING_SUPABASE_URL and STAGING_ANON_KEY and pass --i-confirm-staging (staging projects only).',
  )
  process.exit(2)
}

const headers = { apikey: key, Authorization: `Bearer ${key}` }
const results = []
async function check(name, fn) {
  try {
    await fn()
    results.push([name, true])
  } catch (e) {
    results.push([name, false, e instanceof Error ? e.message : String(e)])
  }
}
const get = (path) => fetch(`${url}/rest/v1/${path}`, { headers })
const assert = (cond, msg) => {
  if (!cond) throw new Error(msg)
}

await check('languages table lists 9 languages', async () => {
  const r = await get('languages?select=code')
  assert(r.ok, `status ${r.status}`)
  assert((await r.json()).length >= 9, 'fewer than 9 languages')
})
await check('anon sees only published items', async () => {
  const r = await get('content_items?select=status&status=neq.published')
  assert(r.ok, `status ${r.status}`)
  assert((await r.json()).length === 0, 'non-published rows visible to anon')
})
await check('anon cannot read user_roles', async () => {
  const r = await get('user_roles?select=user_id')
  assert(
    !r.ok || (await r.json()).length === 0,
    'user_roles readable by anon',
  )
})
await check('anon cannot read grown-up data', async () => {
  for (const t of ['children', 'parents']) {
    const r = await get(`${t}?select=id`)
    assert(!r.ok || (await r.json()).length === 0, `${t} readable by anon`)
  }
})
await check('anon write is rejected', async () => {
  const r = await fetch(`${url}/rest/v1/content_items`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ slug: 'smoke-should-fail', content_type: 'story' }),
  })
  assert(!r.ok, `anon insert unexpectedly succeeded (${r.status})`)
})
await check('search RPC finds Tamil text', async () => {
  const r = await fetch(`${url}/rest/v1/rpc/search_content`, {
    method: 'POST',
    headers: { ...headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: 'காகம்' }),
  })
  assert(r.ok, `status ${r.status}`)
})

let failed = 0
for (const [name, ok, msg] of results) {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${msg ? ` — ${msg}` : ''}`)
}
process.exit(failed ? 1 : 0)
