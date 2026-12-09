import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { createSupabaseAdmin } from './supabaseAdmin'

// CMS-1: what the staff API sends for an edit of the details of an item.
type Call = { table: string; op: string; args: unknown[] }

/** A recording stand-in for the Supabase client: only the calls the details save makes. */
function fakeClient(opts: {
  categories?: Record<string, string>
  updated?: Array<{ id: string }>
  updateError?: { message: string }
}) {
  const calls: Call[] = []
  const client = {
    from(table: string) {
      const record = (op: string, ...args: unknown[]) =>
        calls.push({ table, op, args })
      const builder: Record<string, unknown> = {
        select: (...a: unknown[]) => {
          record('select', ...a)
          return builder
        },
        eq: (...a: unknown[]) => {
          record('eq', ...a)
          return builder
        },
        update: (...a: unknown[]) => {
          record('update', ...a)
          return builder
        },
        maybeSingle: async () => {
          const slug = calls.findLast((c) => c.op === 'eq')!.args[1] as string
          const id = opts.categories?.[slug]
          return { data: id ? { id } : null, error: null }
        },
        // awaiting the update chain
        then: (resolve: (v: unknown) => void) =>
          resolve({
            data: opts.updated ?? [{ id: 'item-1' }],
            error: opts.updateError ?? null,
          }),
      }
      return builder
    },
  }
  return { client: client as unknown as SupabaseClient, calls }
}

const updates = (calls: Call[]) => calls.filter((c) => c.op === 'update')

describe('updateMeta (CMS-1)', () => {
  it('sends every changed field in one update, with the category as its id', async () => {
    const { client, calls } = fakeClient({
      categories: { 'animal-tales': 'cat-9' },
    })
    await createSupabaseAdmin(client).updateMeta('item-1', {
      ageMin: 11,
      ageMax: 12,
      thumbnailUrl: ' /thumbs/new.svg ',
      categorySlug: 'animal-tales',
      countryCode: 'JP',
    })
    expect(updates(calls)).toHaveLength(1)
    expect(updates(calls)[0]!.args[0]).toEqual({
      age_min: 11,
      age_max: 12,
      thumbnail_url: '/thumbs/new.svg',
      category_id: 'cat-9',
      country_code: 'JP',
    })
  })

  it('sends only the fields it was given', async () => {
    const { client, calls } = fakeClient({})
    await createSupabaseAdmin(client).updateMeta('item-1', { ageMax: 9 })
    expect(updates(calls)[0]!.args[0]).toEqual({ age_max: 9 })
  })

  it('clears with null, not by omission', async () => {
    const { client, calls } = fakeClient({})
    await createSupabaseAdmin(client).updateMeta('item-1', {
      categorySlug: null,
      countryCode: null,
      thumbnailUrl: '',
    })
    expect(updates(calls)[0]!.args[0]).toEqual({
      category_id: null,
      country_code: null,
      thumbnail_url: null,
    })
  })

  it('sends nothing for an empty change', async () => {
    const { client, calls } = fakeClient({})
    await createSupabaseAdmin(client).updateMeta('item-1', {})
    expect(calls).toEqual([])
  })

  it('refuses an unknown category instead of clearing the stored one, and writes nothing', async () => {
    const { client, calls } = fakeClient({ categories: {} })
    await expect(
      createSupabaseAdmin(client).updateMeta('item-1', {
        ageMax: 9,
        categorySlug: 'no-such-category',
      }),
    ).rejects.toThrow('Unknown category')
    expect(updates(calls)).toEqual([])
  })

  it('does not report success when no row was updated (a policy hid it)', async () => {
    const { client } = fakeClient({ updated: [] })
    await expect(
      createSupabaseAdmin(client).updateMeta('item-1', { ageMax: 9 }),
    ).rejects.toThrow('Nothing was updated')
  })

  it('passes a database refusal on', async () => {
    const { client } = fakeClient({
      updateError: { message: 'check violated' },
    })
    await expect(
      createSupabaseAdmin(client).updateMeta('item-1', { ageMin: 9 }),
    ).rejects.toThrow('check violated')
  })
})
