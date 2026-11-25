import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  createChild,
  deleteChild,
  listChildren,
  DUPLICATE_NICKNAME_ERROR,
} from './children'
import * as children from './children'
import type { ChildProfileInput } from './types'

function fakeClient() {
  return {
    from: vi.fn(),
  }
}

function client(c: ReturnType<typeof fakeClient>): SupabaseClient {
  return c as unknown as SupabaseClient
}

describe('listChildren', () => {
  it('selects rows for the parent and orders them', async () => {
    const c = fakeClient()
    const order = vi.fn().mockResolvedValue({
      data: [{ id: 'c1', nickname: 'Mila', age_range: '4-5' }],
      error: null,
    })
    const eq = vi.fn().mockReturnValue({ order })
    const select = vi.fn().mockReturnValue({ eq })
    c.from.mockReturnValue({ select })

    const rows = await listChildren(client(c), 'p1')

    expect(c.from).toHaveBeenCalledWith('children')
    expect(select).toHaveBeenCalledWith('*')
    expect(eq).toHaveBeenCalledWith('parent_id', 'p1')
    expect(order).toHaveBeenCalledWith('created_at')
    expect(rows).toHaveLength(1)
  })

  it('throws on database errors', async () => {
    const c = fakeClient()
    const order = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: 'boom' } })
    const eq = vi.fn().mockReturnValue({ order })
    const select = vi.fn().mockReturnValue({ eq })
    c.from.mockReturnValue({ select })
    await expect(listChildren(client(c), 'p1')).rejects.toThrow('boom')
  })
})

describe('createChild', () => {
  it('inserts only the spec allow-list with a trimmed nickname', async () => {
    const c = fakeClient()
    const single = vi.fn().mockResolvedValue({
      data: { id: 'c1', parent_id: 'p1', nickname: 'Mila', age_range: '4-5' },
      error: null,
    })
    const select = vi.fn().mockReturnValue({ single })
    const insert = vi.fn().mockReturnValue({ select })
    c.from.mockReturnValue({ insert })

    const result = await createChild(client(c), 'p1', {
      nickname: '  Mila  ',
      ageRange: '4-5',
    })

    expect(result.ok).toBe(true)
    expect(insert).toHaveBeenCalledWith({
      parent_id: 'p1',
      nickname: 'Mila',
      age_range: '4-5',
    })
    const payload = insert.mock.calls[0]?.[0] as Record<string, unknown>
    expect(Object.keys(payload).sort()).toEqual([
      'age_range',
      'nickname',
      'parent_id',
    ])
  })

  it('rejects invalid profiles before touching the database', async () => {
    const c = fakeClient()
    const result = await createChild(client(c), 'p1', {
      nickname: '',
      ageRange: '8-9' as ChildProfileInput['ageRange'],
    })
    expect(result.ok).toBe(false)
    expect(c.from).not.toHaveBeenCalled()
  })

  it('maps unique violations to the duplicate nickname message', async () => {
    const c = fakeClient()
    const single = vi.fn().mockResolvedValue({
      data: null,
      error: { code: '23505', message: 'duplicate key' },
    })
    const select = vi.fn().mockReturnValue({ single })
    const insert = vi.fn().mockReturnValue({ select })
    c.from.mockReturnValue({ insert })

    const result = await createChild(client(c), 'p1', {
      nickname: 'Mila',
      ageRange: '4-5',
    })

    expect(result.ok).toBe(false)
    expect(result.message).toBe(DUPLICATE_NICKNAME_ERROR)
  })
})

describe('deleteChild', () => {
  it('deletes by id', async () => {
    const c = fakeClient()
    const eq = vi.fn().mockResolvedValue({ error: null })
    const remove = vi.fn().mockReturnValue({ eq })
    c.from.mockReturnValue({ delete: remove })

    const result = await deleteChild(client(c), 'c9')

    expect(remove).toHaveBeenCalled()
    expect(eq).toHaveBeenCalledWith('id', 'c9')
    expect(result.ok).toBe(true)
  })
})

describe('API surface', () => {
  it('has no update function (profiles are immutable, delete + recreate)', () => {
    expect((children as Record<string, unknown>).updateChild).toBeUndefined()
    expect(Object.keys(children)).not.toContain('updateChild')
  })
})
