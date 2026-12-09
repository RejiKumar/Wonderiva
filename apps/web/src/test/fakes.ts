import { vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import type { ChildProfile } from '../lib/types'

export interface FakeClientOptions {
  sessionUser?: { id: string; email?: string } | null
  children?: ChildProfile[]
  /** The grown-up's `parents` row. Default: a new account, with no chosen language. */
  account?: { language: string; language_selected_at: string | null }
}

/** One update of the account row, as it reaches the database. */
export interface ParentsWrite {
  language: string
  /** The version the write names. */
  version: unknown
  /** Applies it now, as the database would. */
  apply: () => { data: unknown[]; error: null }
}

export function fakeClient(options: FakeClientOptions = {}) {
  let childrenRows: ChildProfile[] = [...(options.children ?? [])]
  let nextId = 1

  const calls = {
    inserts: [] as Record<string, unknown>[],
    deletes: [] as { id: string }[],
    updates: [] as Record<string, unknown>[],
    /** Account ids whose language was read. */
    reads: [] as string[],
    /** Account ids whose choice version was looked up by a save. */
    versionReads: [] as string[],
    invokes: [] as string[],
  }
  const account = {
    ...(options.account ?? { language: 'en', language_selected_at: null }),
  }

  /** When set, child writes fail with this database error. */
  let childrenError: { code: string; message: string } | null = null
  /** Overrides the answer to a parents update; the default stores it as the database would. */
  let parentsAnswer: ((write: ParentsWrite) => Promise<unknown>) | null = null
  let parentsRead: (() => Promise<unknown>) | null = null
  let parentsVersion: (() => Promise<unknown>) | null = null
  let stamps = 0

  /**
   * The database's part of an update, at the moment it is applied: a write that names a version changes the row
   * only if it still has that one, a write that names none always does, and every write of the language records a
   * new version (migration 9).
   */
  function store(id: unknown, language: string, version: unknown) {
    if (
      version !== undefined &&
      version !== (account.language_selected_at ?? null)
    )
      return { data: [], error: null }
    account.language = language
    account.language_selected_at = `2026-11-28T00:00:00.${String(++stamps).padStart(6, '0')}+00:00`
    return { data: [{ id, language }], error: null }
  }

  function childrenBuilder() {
    return {
      select: () => ({
        eq: (column: string, value: unknown) => ({
          order: async () => ({
            data: childrenRows.filter(
              (row) =>
                (row as unknown as Record<string, unknown>)[column] === value,
            ),
            error: null,
          }),
        }),
      }),
      insert: (payload: Record<string, unknown>) => {
        calls.inserts.push(payload)
        return {
          select: () => ({
            single: async () => {
              if (childrenError) return { data: null, error: childrenError }
              const nickname = String(payload.nickname ?? '')
              const parentId = String(payload.parent_id ?? '')
              const duplicate = childrenRows.some(
                (row) =>
                  row.parent_id === parentId &&
                  row.nickname.toLowerCase() === nickname.toLowerCase(),
              )
              if (duplicate)
                return {
                  data: null,
                  error: {
                    code: '23505',
                    message: 'duplicate key value violates unique constraint',
                  },
                }
              const row: ChildProfile = {
                id: `c${nextId++}`,
                parent_id: parentId,
                nickname,
                age_range: payload.age_range as ChildProfile['age_range'],
                created_at: new Date().toISOString(),
              }
              childrenRows.push(row)
              return { data: row, error: null }
            },
          }),
        }
      },
      delete: () => ({
        eq: async (_column: string, value: unknown) => {
          if (childrenError) return { error: childrenError }
          calls.deletes.push({ id: String(value) })
          childrenRows = childrenRows.filter((row) => row.id !== value)
          return { error: null }
        },
      }),
    }
  }

  function parentsBuilder() {
    return {
      select: (columns: string) => ({
        eq: async (_column: string, value: unknown) => {
          // A save looks up the version without asking for the language: a request of its own.
          if (!columns.split(/,\s*/).includes('language')) {
            calls.versionReads.push(String(value))
            const { language_selected_at } = account
            return parentsVersion
              ? parentsVersion()
              : {
                  data: [{ id: value, language_selected_at }],
                  error: null,
                }
          }
          calls.reads.push(String(value))
          return parentsRead
            ? parentsRead()
            : { data: [{ id: value, ...account }], error: null }
        },
      }),
      update: (payload: { language: string }) => ({
        eq: (_column: string, id: unknown) => {
          const naming = (version: unknown) => ({
            select: async () => {
              const apply = () => store(id, payload.language, version)
              calls.updates.push(payload)
              return parentsAnswer
                ? parentsAnswer({ language: payload.language, version, apply })
                : apply()
            },
          })
          const named = (_versionColumn: string, version: unknown) =>
            naming(version)
          return { ...naming(undefined), eq: named, is: named }
        },
      }),
    }
  }

  let session: unknown = options.sessionUser
    ? { user: options.sessionUser }
    : null
  type Listener = (event: string, session: unknown) => void
  const listeners: Listener[] = []

  const impl = {
    auth: {
      getSession: vi.fn(async () => ({ data: { session } })),
      onAuthStateChange: vi.fn((cb: Listener) => {
        listeners.push(cb)
        return { data: { subscription: { unsubscribe: vi.fn() } } }
      }),
      resetPasswordForEmail: vi.fn().mockResolvedValue({ error: null }),
      updateUser: vi.fn().mockResolvedValue({ error: null }),
      signInWithPassword: vi.fn().mockResolvedValue({
        data: {
          user: options.sessionUser ?? {
            id: 'parent-1',
            email: 'parent@example.com',
          },
        },
        error: null,
      }),
      signUp: vi.fn().mockResolvedValue({
        data: {
          user: { id: 'parent-1', email: 'parent@example.com' },
          session: { access_token: 'token' },
        },
        error: null,
      }),
      signOut: vi.fn().mockResolvedValue({ error: null }),
      getUser: vi.fn(async () => ({
        data: {
          user:
            (session as { user?: FakeClientOptions['sessionUser'] } | null)
              ?.user ?? null,
        },
      })),
    },
    functions: {
      invoke: vi.fn().mockResolvedValue({ error: null }),
    },
    from: vi.fn((table: string) =>
      table === 'children' ? childrenBuilder() : parentsBuilder(),
    ),
    __calls: calls,
    __failChildren: (error: { code: string; message: string }) => {
      childrenError = error
    },
    __answerParents: (answer: (write: ParentsWrite) => Promise<unknown>) => {
      parentsAnswer = answer
    },
    /** Overrides the answer to a save's version lookup. */
    __answerParentsVersion: (answer: (() => Promise<unknown>) | null) => {
      parentsVersion = answer
    },
    /** Overrides the answer to reading the account row. */
    __answerParentsRead: (answer: (() => Promise<unknown>) | null) => {
      parentsRead = answer
    },
    __account: account,
    /** What the client currently has stored; set it before emitting the matching event. */
    __setSession: (next: unknown) => {
      session = next
    },
    /** Simulate a Supabase auth event (e.g. PASSWORD_RECOVERY from an email link). */
    __emit: (event: string, next: unknown) =>
      listeners.forEach((l) => l(event, next)),
    __setChildren: (rows: ChildProfile[]) => {
      childrenRows = rows
    },
  }

  return impl
}

export type FakeClient = ReturnType<typeof fakeClient>

export function asClient(fake: FakeClient): SupabaseClient {
  return fake as unknown as SupabaseClient
}
