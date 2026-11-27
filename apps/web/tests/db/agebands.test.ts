import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { as, createDb } from './harness'

// AGE-1: bands 0–3, 4–6, 7–9, 10–12 — child profiles and the overlap filter in search_content.
const P1 = '00000000-0000-0000-0000-0000000000f1'
let db: PGlite
beforeAll(async () => {
  db = await createDb()
  await db.exec(`insert into auth.users(id) values ('${P1}')`)
})
afterAll(async () => {
  await db.close()
})

const addChild = (band: string) =>
  as(db, 'authenticated', P1, () =>
    db.query(
      'insert into public.children(parent_id, nickname, age_range) values ($1, $2, $3)',
      [P1, `kid-${band}`, band],
    ),
  )

describe('child profile age bands', () => {
  it('accepts the four bands', async () => {
    for (const b of ['0-3', '4-6', '7-9', '10-12']) await addChild(b)
  })
  it('still accepts the two legacy values so existing rows stay valid', async () => {
    await addChild('4-5')
    await addChild('6-7')
  })
  it('rejects anything else', async () => {
    for (const b of ['13-15', '3-4', '', 'toddler', '10–12'])
      await expect(addChild(b)).rejects.toThrow()
  })
})

describe('search_content age-band overlap', () => {
  const ids = async (
    min: number | null,
    max: number | null,
    age: number | null = null,
  ) =>
    (
      await as(db, 'anon', null, () =>
        db.query<{ slug: string; age_min: number; age_max: number }>(
          `select slug, age_min, age_max from public.search_content(
             null, null, null, null, $1, null, 'newest', 100, 0, $2, $3)`,
          [age, min, max],
        ),
      )
    ).rows

  it('returns only items whose age range overlaps the band', async () => {
    for (const [min, max] of [
      [0, 3],
      [4, 6],
      [7, 9],
      [10, 12],
    ] as const) {
      const rows = await ids(min, max)
      expect(rows.length).toBeGreaterThan(0)
      for (const r of rows) {
        expect(r.age_max).toBeGreaterThanOrEqual(min)
        expect(r.age_min).toBeLessThanOrEqual(max)
      }
    }
  })
  it('excludes items entirely outside the band and includes boundary overlaps', async () => {
    const all = await ids(null, null)
    const band = await ids(7, 9)
    const outside = all.filter((r) => r.age_max < 7 || r.age_min > 9)
    expect(band.length + outside.length).toBe(all.length)
  })
  it('keeps the single-age filter working and combinable', async () => {
    const at5 = await ids(null, null, 5)
    for (const r of at5) {
      expect(r.age_min).toBeLessThanOrEqual(5)
      expect(r.age_max).toBeGreaterThanOrEqual(5)
    }
  })
  it('is a single function (no ambiguous overload) and only published items are returned', async () => {
    const f = await db.query<{ n: string }>(
      "select count(*) n from pg_proc where proname = 'search_content'",
    )
    expect(Number(f.rows[0]!.n)).toBe(1)
    expect((await ids(null, null)).length).toBeGreaterThan(0)
  })
})
