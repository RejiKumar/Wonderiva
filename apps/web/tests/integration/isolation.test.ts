// Two-account isolation against a real Supabase project (design D2, task 4.1).
//
// Skipped unless every INTEGRATION_* var below is set, so `npm run check` and
// CI stay green without secrets. Point them at a staging project that has the
// migration applied and two email-confirmed parent accounts (task 1.4):
//
//   INTEGRATION_SUPABASE_URL=...
//   INTEGRATION_SUPABASE_ANON_KEY=...
//   INTEGRATION_PARENT_A_EMAIL=...  INTEGRATION_PARENT_A_PASSWORD=...
//   INTEGRATION_PARENT_B_EMAIL=...  INTEGRATION_PARENT_B_PASSWORD=...
//
// Run with: npm run test:integration
import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

const url = process.env.INTEGRATION_SUPABASE_URL
const anonKey = process.env.INTEGRATION_SUPABASE_ANON_KEY
const aEmail = process.env.INTEGRATION_PARENT_A_EMAIL
const aPassword = process.env.INTEGRATION_PARENT_A_PASSWORD
const bEmail = process.env.INTEGRATION_PARENT_B_EMAIL
const bPassword = process.env.INTEGRATION_PARENT_B_PASSWORD

const ready = Boolean(
  url && anonKey && aEmail && aPassword && bEmail && bPassword,
)

if (!ready) {
  console.warn(
    '[integration] skipped: set INTEGRATION_SUPABASE_URL, ' +
      'INTEGRATION_SUPABASE_ANON_KEY, INTEGRATION_PARENT_A_EMAIL/' +
      'PASSWORD and INTEGRATION_PARENT_B_EMAIL/PASSWORD to run.',
  )
}

function client(): SupabaseClient {
  return createClient(url!, anonKey!, { auth: { persistSession: false } })
}

let a: SupabaseClient
let b: SupabaseClient
let aUserId = ''
let createdChildId = ''

describe.skipIf(!ready)('two-account isolation (staging)', () => {
  beforeAll(async () => {
    a = client()
    b = client()

    const signA = await a.auth.signInWithPassword({
      email: aEmail!,
      password: aPassword!,
    })
    const signB = await b.auth.signInWithPassword({
      email: bEmail!,
      password: bPassword!,
    })
    expect(signA.error, signA.error?.message).toBeNull()
    expect(signB.error, signB.error?.message).toBeNull()

    aUserId = signA.data.user?.id ?? ''
    expect(aUserId).not.toBe('')

    const created = await a
      .from('children')
      .insert({
        parent_id: aUserId,
        nickname: `Iso-${Date.now()}`,
        age_range: '4-5',
      })
      .select('id')
      .single()
    expect(created.error, created.error?.message).toBeNull()
    createdChildId = created.data?.id ?? ''
    expect(createdChildId).not.toBe('')
  })

  afterAll(async () => {
    if (createdChildId) {
      await a.from('children').delete().eq('id', createdChildId)
    }
    await a?.auth.signOut()
    await b?.auth.signOut()
  })

  it("B's listChildren omits A's profile", async () => {
    const { data, error } = await b.from('children').select('id')
    expect(error, error?.message).toBeNull()
    expect(
      ((data ?? []) as { id: string }[]).map((row) => row.id),
    ).not.toContain(createdChildId)
  })

  it("B deleting A's profile is a no-op", async () => {
    const deleted = await b
      .from('children')
      .delete()
      .eq('id', createdChildId)
      .select('id')
    expect(deleted.error, deleted.error?.message).toBeNull()
    expect((deleted.data ?? []) as { id: string }[]).toHaveLength(0)

    // A's profile is untouched.
    const { data } = await a
      .from('children')
      .select('id')
      .eq('id', createdChildId)
    expect(((data ?? []) as { id: string }[]).map((row) => row.id)).toContain(
      createdChildId,
    )
  })

  it('an unauthenticated client reads no rows', async () => {
    const { data } = await client().from('children').select('id')
    expect((data ?? []) as { id: string }[]).toHaveLength(0)
  })

  it('an unauthenticated insert is rejected', async () => {
    const { error } = await client()
      .from('children')
      .insert({ parent_id: aUserId, nickname: 'Nope', age_range: '4-5' })
    expect(error).not.toBeNull()
  })
})
