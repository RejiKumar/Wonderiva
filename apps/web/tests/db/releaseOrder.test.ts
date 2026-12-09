import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { applyMigration, as, createDb } from './harness'

// What docs/deployment.md "Language choice migration" says about release order, checked against the database
// with the two statements the app sent up to commit 47a4e77 (src/lib/auth.ts). The app now looks up the choice
// record before it writes, so it cannot save without migration 9: see saveOrder.test.ts.
const CHOICE = '20261127130000_language_choice.sql'
const A = '00000000-0000-0000-0000-00000000000a'
const B = '00000000-0000-0000-0000-00000000000b'

const appRead = (db: PGlite, user: string) =>
  as(db, 'authenticated', user, () =>
    db.query(
      `select id, language, language_selected_at from public.parents where id = '${user}'`,
    ),
  )
const appSave = (db: PGlite, user: string, language: string) =>
  as(db, 'authenticated', user, () =>
    db.query(
      `update public.parents set language = '${language}' where id = '${user}' returning id, language`,
    ),
  )
const marker = async (db: PGlite, user: string) =>
  (
    await db.query<{ language: string; language_selected_at: string | null }>(
      `select language, language_selected_at from public.parents where id = '${user}'`,
    )
  ).rows[0]!

describe('the app released before migration 9', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await createDb({ seed: false, stopBefore: CHOICE })
    await db.exec(`insert into auth.users(id) values ('${A}')`)
  })
  afterAll(async () => {
    await db.close()
  })

  it('cannot read the saved language', async () => {
    await expect(appRead(db, A)).rejects.toThrow(/language_selected_at/)
  })
  it('can still save, and the choice is not recorded as one', async () => {
    const saved = await appSave(db, A, 'en')
    expect(saved.rows).toEqual([{ id: A, language: 'en' }])
    await applyMigration(db, CHOICE)
    // English chosen in that window cannot be told from the default
    expect(await marker(db, A)).toEqual({
      language: 'en',
      language_selected_at: null,
    })
  })
})

describe('after migration 9', () => {
  let db: PGlite
  beforeAll(async () => {
    db = await createDb({ seed: false })
    await db.exec(`insert into auth.users(id) values ('${A}'),('${B}')`)
  })
  afterAll(async () => {
    await db.close()
  })

  it('records any update that names the language, also one run by the owner', async () => {
    await db.exec('update public.parents set language = language')
    expect((await marker(db, A)).language_selected_at).not.toBeNull()
    expect((await marker(db, B)).language_selected_at).not.toBeNull()
  })

  // Rolling back the database first leaves a released app that still reads the column.
  it('breaks the read, not the save, of the app released up to 47a4e77 if the column is dropped (the current app cannot save either: saveOrder.test.ts)', async () => {
    await db.exec(`drop trigger parents_language_selected on public.parents;
      drop function public.parents_language_selected();
      alter table public.parents drop column language_selected_at;`)
    await expect(appRead(db, A)).rejects.toThrow(/language_selected_at/)
    expect((await appSave(db, A, 'ta')).rows).toEqual([
      { id: A, language: 'ta' },
    ])
  })
})
