import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import type { SupabaseClient } from '@supabase/supabase-js'
import { updateLanguage, type SaveOrder } from '../../src/lib/auth'
import { as, createDb, type DefaultPrivileges } from './harness'

// I18N-9: a late older save must not overwrite a newer one. The app's own `updateLanguage` runs here against the
// real migrations as the `authenticated` role, with each write held back until the test lets it reach the database.
// The client below only translates the few calls that function makes; PostgREST itself is not exercised.
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'

type Filter = [column: string, value: string | null]
interface Gate {
  arrive: () => void
}

/** Columns come back as PostgREST words them: timestamps as JSON text with microseconds. */
const column = (name: string) =>
  name === 'language_selected_at'
    ? `to_json(language_selected_at)#>>'{}' as language_selected_at`
    : name

function client(db: PGlite, userId: string, held: Gate[], hold: () => boolean) {
  const query = (table: string) => {
    const filters: Filter[] = []
    let set: Record<string, string> | null = null
    let columns = ''
    const run = async () => {
      const values: string[] = []
      const bind = (v: string) => `$${values.push(v)}`
      const assignments = set
        ? Object.entries(set).map(([k, v]) => `${k} = ${bind(v)}`)
        : []
      const where = filters
        .map(([k, v]) => (v === null ? `${k} is null` : `${k} = ${bind(v)}`))
        .join(' and ')
      const list = columns
        .split(',')
        .map((c) => column(c.trim()))
        .join(', ')
      const sql = set
        ? `update public.${table} set ${assignments.join(', ')} where ${where} returning ${list}`
        : `select ${list} from public.${table} where ${where}`
      if (set && hold())
        await new Promise<void>((arrive) => held.push({ arrive }))
      try {
        const { rows } = await as(db, 'authenticated', userId, () =>
          db.query(sql, values),
        )
        return { data: rows, error: null }
      } catch (error) {
        return { data: null, error }
      }
    }
    const builder = {
      select(c: string) {
        columns = c
        return builder
      },
      update(v: Record<string, string>) {
        set = v
        return builder
      },
      eq(k: string, v: string) {
        filters.push([k, v])
        return builder
      },
      is(k: string, v: null) {
        filters.push([k, v])
        return builder
      },
      then<T>(done: (r: Awaited<ReturnType<typeof run>>) => T) {
        return run().then(done)
      },
    }
    return builder
  }
  return {
    auth: { getUser: async () => ({ data: { user: { id: userId } } }) },
    from: query,
  } as unknown as SupabaseClient
}

describe.each<DefaultPrivileges>(['open', 'revoked'])(
  'the order of language saves in the database (%s default privileges)',
  (defaultPrivileges) => {
    let db: PGlite
    let held: Gate[]
    let holding: boolean
    beforeAll(async () => {
      db = await createDb({ seed: false, defaultPrivileges })
      await db.exec(`insert into auth.users(id) values ('${A}'),('${B}')`)
    })
    beforeEach(async () => {
      held = []
      holding = false
      // The owner resets the rows between cases; the trigger is off so that no choice is recorded.
      await db.exec(`alter table public.parents disable trigger parents_language_selected;
        update public.parents set language = 'en', language_selected_at = null;
        alter table public.parents enable trigger parents_language_selected;`)
    })
    afterAll(async () => {
      await db.close()
    })

    const save = (language: string, order?: SaveOrder) =>
      updateLanguage(
        client(db, A, held, () => holding),
        language,
        A,
        order,
      )
    /** Starts a save whose write is held on its way to the database. */
    const sendHeld = async (language: string, order?: SaveOrder) => {
      holding = true
      const waiting = held.length
      const answer = save(language, order)
      await expect.poll(() => held.length).toBe(waiting + 1)
      holding = false
      return { answer, arrive: held[waiting]!.arrive }
    }
    const row = async (id: string) =>
      (
        await db.query<{ language: string; marker: string | null }>(
          `select language, language_selected_at::text as marker from public.parents where id = '${id}'`,
        )
      ).rows[0]!
    /**
     * The database stamps a choice with now(), and PGlite's clock has millisecond resolution: two saves within one
     * millisecond would carry the same version. Polls the clock (no sleeping) until a new stamp differs from the
     * one the row has.
     */
    const afterStamp = async (id: string) => {
      const { marker } = await row(id)
      if (marker === null) return
      await expect
        .poll(
          async () =>
            (
              await db.query<{ later: boolean }>(
                `select clock_timestamp() > '${marker}'::timestamptz as later`,
              )
            ).rows[0]!.later,
        )
        .toBe(true)
    }

    it.each([
      ['no choice was recorded before', false],
      ['a choice was already recorded', true],
    ])(
      'keeps the newer save when the older one arrives afterwards and %s',
      async (_name, recorded) => {
        if (recorded) expect((await save('fr')).ok).toBe(true)
        let current = true
        const older = await sendHeld('ta', {
          wanted: () => current,
          overtaking: false,
        })
        current = false
        await afterStamp(A)
        expect(
          (await save('ml', { wanted: () => true, overtaking: true })).ok,
        ).toBe(true)
        const stored = await row(A)
        older.arrive()
        expect((await older.answer).ok).toBe(false)
        expect(await row(A)).toEqual(stored)
        expect(stored.language).toBe('ml')
      },
    )

    it('ends with the newer save when the older one arrives between its lookup and its write', async () => {
      let current = true
      const older = await sendHeld('ta', {
        wanted: () => current,
        overtaking: false,
      })
      current = false
      const newer = await sendHeld('ml', {
        wanted: () => true,
        overtaking: true,
      })
      older.arrive()
      expect((await older.answer).ok).toBe(true)
      holding = false
      newer.arrive()
      expect((await newer.answer).ok).toBe(true)
      expect((await row(A)).language).toBe('ml')
    })

    it('does not replace a choice stored by someone else since its lookup', async () => {
      const mine = await sendHeld('ta')
      expect((await save('ar')).ok).toBe(true)
      mine.arrive()
      expect((await mine.answer).ok).toBe(false)
      expect((await row(A)).language).toBe('ar')
    })

    it('records a new version on every save and touches no other parent', async () => {
      const other = await row(B)
      expect((await save('ta')).ok).toBe(true)
      const first = await row(A)
      await afterStamp(A)
      expect((await save('ta')).ok).toBe(true)
      const second = await row(A)
      expect(first.marker).not.toBeNull()
      expect(second.marker).not.toBe(first.marker)
      expect(await row(B)).toEqual(other)
    })
  },
)

// Release order: the current app cannot save before migration 9 (docs/deployment.md).
describe('the app released before migration 9', () => {
  it('reports the save as failed and writes nothing', async () => {
    const db = await createDb({
      seed: false,
      stopBefore: '20261127130000_language_choice.sql',
    })
    try {
      await db.exec(`insert into auth.users(id) values ('${A}')`)
      const result = await updateLanguage(
        client(db, A, [], () => false),
        'ta',
        A,
      )
      expect(result.ok).toBe(false)
      expect(
        (await db.query('select language from public.parents')).rows,
      ).toEqual([{ language: 'en' }])
    } finally {
      await db.close()
    }
  })
})
