import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import type { PGlite } from '@electric-sql/pglite'
import { LANGUAGES } from '../../src/i18n/languages'
import { chosenLanguage } from '../../src/lib/auth'
import { applyMigration, as, createDb } from './harness'
import { RUNNER_NAMES, RUNNERS, statements } from './runners'

// DB-1..DB-4: the SQL in docs/deployment.md is run here exactly as written there.
const doc = readFileSync(
  resolve(__dirname, '../../../../docs/deployment.md'),
  'utf8',
)
const blocks = [...doc.matchAll(/```sql\r?\n([\s\S]*?)```/g)].map((m) => m[1]!)
function block(what: string, test: (sql: string) => boolean) {
  const found = blocks.filter(test)
  if (found.length !== 1)
    throw new Error(
      `docs/deployment.md: expected one SQL block for ${what}, found ${found.length}`,
    )
  return found[0]!
}
const correctionBlock = () =>
  block(
    'a language correction',
    (s) =>
      s.includes('disable trigger parents_language_selected') &&
      !s.includes('parents_restore'),
  )
const restoreBlock = () =>
  block('restoring language values', (s) => s.includes('parents_restore'))
/** The statement of the "check after applying" list that looks for a trigger on `table`. */
function triggerCheck(table: string, trigger: string) {
  const statements = blocks
    .filter((s) => !s.includes('disable trigger'))
    .flatMap((s) => s.split(/;[ \t]*\r?\n/))
    .filter((s) => s.includes('pg_trigger') && s.includes(`'${trigger}'`))
  if (!statements.length) throw new Error(`no documented check for ${table}`)
  return statements
}
/** Puts other statements where the document has its example. */
function between(sql: string, name: string, replacement: string) {
  const marked = new RegExp(`(-- >>> ${name}\\n)[\\s\\S]*?(-- <<< ${name})`)
  const text = sql.replaceAll('\r\n', '\n')
  if (marked.test(text)) return text.replace(marked, `$1${replacement}\n$2`)
  // the earlier form of the block: a comment line where the statements go
  return text.replace(`-- the ${name}\n`, `${replacement}\n`)
}

async function run(db: PGlite, sql: string) {
  try {
    await db.exec(sql)
  } catch (e) {
    await db.exec('rollback')
    throw e
  }
}

const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`
const THEN = '2026-01-02 03:04:05+00'
/** [account, language, chosen on record] */
const PEOPLE: [number, string, boolean][] = [
  [1, 'en', false], // never chose
  [2, 'ta', false], // chosen before choices were recorded: still counts
  [3, 'en', true], // chose English
  [4, 'en-GB', true], // a recorded code the app does not offer
  [5, 'en-GB', false], // the same without a record: counts as nothing
]

async function people(db: PGlite) {
  await db.exec(`insert into auth.users(id) values ${PEOPLE.map(([n]) => `('${id(n)}')`).join(',')};
    alter table public.parents disable trigger parents_language_selected;
    ${PEOPLE.map(([n, language, marked]) => `update public.parents set language = '${language}', language_selected_at = ${marked ? `'${THEN}'` : 'null'} where id = '${id(n)}';`).join('\n')}
    alter table public.parents enable trigger parents_language_selected;`)
}
const parents = async (db: PGlite) =>
  (
    await db.query<{
      id: string
      language: string
      language_selected_at: Date | null
    }>(
      'select id, language, language_selected_at from public.parents order by id',
    )
  ).rows
const enabled = async (db: PGlite) =>
  (
    await db.query<{ tgenabled: string }>(
      "select tgenabled from pg_trigger where tgrelid = 'public.parents'::regclass and tgname = 'parents_language_selected'",
    )
  ).rows[0]?.tgenabled
/** What the app takes as each person's choice. */
const choices = async (db: PGlite) =>
  (await parents(db)).map((row) => chosenLanguage(row))

let db: PGlite
beforeEach(async () => {
  db = await createDb({ seed: false })
  await people(db)
})
afterEach(async () => {
  await db.close()
})

describe('the documented trigger checks (DB-2)', () => {
  it.each([
    ['public.parents', 'parents_language_selected'],
    ['public.content_translations', 'content_translations_touch'],
  ])('pass only while the trigger on %s is enabled', async (table, name) => {
    for (const check of triggerCheck(table, name))
      expect((await db.query(check)).rows).toHaveLength(1)
    for (const off of ['disable trigger', 'enable replica trigger']) {
      await db.exec(`alter table ${table} ${off} ${name}`)
      for (const check of triggerCheck(table, name))
        expect((await db.query(check)).rows, off).toHaveLength(0)
    }
  })
})

describe('the documented language correction (DB-1)', () => {
  it('as written: corrects the example, keeps every record and every choice', async () => {
    const before = await parents(db)
    await run(db, correctionBlock())
    const after = await parents(db)
    expect(after.map((r) => r.language)).toEqual(['en', 'ta', 'en', 'en', 'en'])
    expect(after.map((r) => r.language_selected_at)).toEqual(
      before.map((r) => r.language_selected_at),
    )
    expect(await choices(db)).toEqual([null, 'ta', 'en', 'en', null])
    expect(await enabled(db)).toBe('O')
  })
  it('keeps the values of markers and records nothing, also for a recorded row', async () => {
    await run(
      db,
      between(
        correctionBlock(),
        'correction',
        `update public.parents set language = 'fr' where id = '${id(3)}';`,
      ),
    )
    expect((await parents(db))[2]).toMatchObject({
      language: 'fr',
      language_selected_at: new Date(THEN),
    })
    expect(await enabled(db)).toBe('O')
  })
  it.each([
    [
      'start to count rows without a record as chosen',
      "update public.parents set language = 'ml' where language = 'en-GB';",
      /count as chosen|choice/,
    ],
    [
      'lose a language kept without a record',
      "update public.parents set language = 'en' where language = 'ta';",
      /choice/,
    ],
    [
      'change a record',
      'update public.parents set language_selected_at = now() where language_selected_at is not null;',
      /recorded/,
    ],
    [
      'remove a record',
      `update public.parents set language_selected_at = null where id = '${id(3)}';`,
      /recorded/,
    ],
    [
      'replace a recorded choice with a language the app does not offer',
      `update public.parents set language = 'de' where id = '${id(3)}';`,
      /does not offer/,
    ],
    [
      'delete an account row',
      `delete from public.parents where id = '${id(1)}';`,
      /added or removed/,
    ],
    ['fail half-way', 'select 1 / 0;', /division by zero/],
  ])(
    'refuses a correction that would %s, and leaves the trigger on',
    async (_, correction, message) => {
      const before = await parents(db)
      await expect(
        run(db, between(correctionBlock(), 'correction', correction)),
      ).rejects.toThrow(message)
      expect(await parents(db)).toEqual(before)
      expect(await enabled(db)).toBe('O')
    },
  )
  it.each(['disable trigger', 'enable replica trigger'])(
    'does not start when the trigger is not enabled (%s)',
    async (off) => {
      await db.exec(
        `alter table public.parents ${off} parents_language_selected`,
      )
      const before = await parents(db)
      await expect(run(db, correctionBlock())).rejects.toThrow(/not enabled/)
      expect(await parents(db)).toEqual(before)
    },
  )
  it('does not start when the trigger is missing', async () => {
    await db.exec('drop trigger parents_language_selected on public.parents')
    await expect(run(db, correctionBlock())).rejects.toThrow(/missing/)
  })
  it('names the languages the app offers besides English', () => {
    const lists = [...correctionBlock().matchAll(/in \(('ta'[^)]*)\)/g)]
    expect(lists.length).toBeGreaterThan(0)
    for (const [, list] of lists)
      expect(list!.match(/[a-z]+/g)).toEqual(
        LANGUAGES.map((l) => l.code).filter((c) => c !== 'en'),
      )
  })
  it('records choices again afterwards', async () => {
    await run(db, correctionBlock())
    await as(db, 'authenticated', id(1), () =>
      db.query("update public.parents set language = 'en'"),
    )
    expect((await choices(db))[0]).toBe('en')
  })
})

// M-2: the blocks must not depend on the tool stopping at the first error, or running them in one piece.
describe('the maintenance blocks, however they are run (M-2)', () => {
  const snapshot = async () => ({
    parents: await parents(db),
    trigger: await enabled(db),
  })
  const correct = (statement: string) => () =>
    between(correctionBlock(), 'correction', statement)
  const rows = `insert into parents_restore values ('${id(1)}', 'fr', '${THEN}');`
  const refused: [string, () => string, string?][] = [
    [
      'a choice created without a record',
      correct(
        `update public.parents set language = 'ml' where id = '${id(1)}';`,
      ),
    ],
    [
      'records erased',
      correct('update public.parents set language_selected_at = null;'),
    ],
    [
      'an account row deleted',
      correct(`delete from public.parents where id = '${id(1)}';`),
    ],
    [
      'a correction that fails after a first change',
      correct(
        `update public.parents set language = 'fr' where id = '${id(3)}';\nperform 1 / 0;`,
      ),
    ],
    [
      'a correction with the trigger found disabled',
      correct(
        "update public.parents set language = 'ta' where id is not null;",
      ),
      'disable trigger',
    ],
    [
      'a restore with the trigger found disabled',
      () => between(restoreBlock(), 'backup rows', rows),
      'disable trigger',
    ],
    [
      'a restore with the trigger in replica mode',
      () => between(restoreBlock(), 'backup rows', rows),
      'enable replica trigger',
    ],
    ['a restore with no rows loaded', () => restoreBlock()],
    [
      'a commit typed into the correction',
      correct(
        `update public.parents set language = 'ml' where id = '${id(1)}';
commit;`,
      ),
    ],
    [
      'a commit typed among the backup rows',
      () =>
        between(
          restoreBlock(),
          'backup rows',
          `${rows}
commit;`,
        ),
    ],
  ]

  it('are one statement each', () => {
    expect(statements(correctionBlock())).toHaveLength(1)
    expect(statements(restoreBlock())).toHaveLength(1)
  })
  describe.each(RUNNER_NAMES)('%s', (runner) => {
    it.each(refused)(
      '%s: nothing is committed and the trigger stays as found',
      async (_, sql, found) => {
        if (found)
          await db.exec(
            `alter table public.parents ${found} parents_language_selected`,
          )
        const before = await snapshot()
        await RUNNERS[runner]!(db, sql(), async () => {
          expect(await snapshot()).toEqual(before)
        })
        expect(await snapshot()).toEqual(before)
      },
    )
    it('an account deleted and added again keeps its child profiles', async () => {
      await db.exec(
        `insert into public.children(parent_id, nickname, age_range) values ('${id(1)}', 'Test child', '4-5')`,
      )
      const before = await snapshot()
      await RUNNERS[runner]!(
        db,
        between(
          correctionBlock(),
          'correction',
          `delete from public.parents where id = '${id(1)}';
insert into public.parents(id, language) values ('${id(1)}', 'en');`,
        ),
      )
      expect(await snapshot()).toEqual(before)
      expect(
        (await db.query('select 1 from public.children')).rows,
      ).toHaveLength(1)
    })
    it('the allowed correction and restore still work', async () => {
      await RUNNERS[runner]!(db, correctionBlock())
      expect((await parents(db)).map((r) => r.language)).toEqual([
        'en',
        'ta',
        'en',
        'en',
        'en',
      ])
      await RUNNERS[runner]!(db, between(restoreBlock(), 'backup rows', rows))
      expect((await parents(db))[0]).toMatchObject({
        language: 'fr',
        language_selected_at: new Date(THEN),
      })
      expect(await enabled(db)).toBe('O')
    })
  })
  it('the instructions run psql without the personal start-up file', () => {
    expect(doc).toContain('psql -X')
  })
})

describe('what owner statements do to the record (DB-3)', () => {
  const row = async (n: number) => (await parents(db))[n - 1]!

  it('an update that names the language replaces a supplied time', async () => {
    await db.exec(
      `update public.parents set language = 'fr', language_selected_at = '${THEN}' where id = '${id(1)}'`,
    )
    expect((await row(1)).language_selected_at).not.toEqual(new Date(THEN))
    expect((await row(1)).language_selected_at).not.toBeNull()
  })
  it('an upsert onto an existing row records a choice', async () => {
    await db.exec(
      `insert into public.parents(id, language) values ('${id(1)}', 'en')
       on conflict (id) do update set language = excluded.language`,
    )
    expect((await row(1)).language_selected_at).not.toBeNull()
  })
  it('an insert keeps exactly what is supplied', async () => {
    await db.exec(`delete from public.parents where id = '${id(1)}';
      insert into public.parents(id, language) values ('${id(1)}', 'fr')`)
    expect((await row(1)).language_selected_at).toBeNull()
  })
  it('replica mode does not run the trigger', async () => {
    await db.exec(`set session_replication_role = replica;
      update public.parents set language = 'fr' where id = '${id(1)}';
      set session_replication_role = origin;`)
    expect((await row(1)).language_selected_at).toBeNull()
  })
  it('the documented restore puts values and records back as they were', async () => {
    const backup = await parents(db)
    await db.exec("update public.parents set language = 'zh'") // damage
    await run(
      db,
      between(
        restoreBlock(),
        'backup rows',
        `insert into parents_restore values ${backup
          .map(
            (r) =>
              `('${r.id}', '${r.language}', ${r.language_selected_at ? `'${r.language_selected_at.toISOString()}'` : 'null'})`,
          )
          .join(',')};`,
      ),
    )
    expect(await parents(db)).toEqual(backup)
    expect(await enabled(db)).toBe('O')
  })
  it('the restore as written, with no rows loaded, stops and changes nothing', async () => {
    const before = await parents(db)
    await expect(run(db, restoreBlock())).rejects.toThrow(/no backup rows/)
    expect(await parents(db)).toEqual(before)
    expect(await enabled(db)).toBe('O')
  })
})

describe('the record is protected by grants only (DB-4)', () => {
  const write = () =>
    as(db, 'authenticated', id(1), () =>
      db.query('update public.parents set language_selected_at = now()'),
    )
  it('a table-wide grant opens it; running the grant migrations again closes it', async () => {
    await expect(write()).rejects.toThrow(/permission denied/)
    // what restoring the saved privileges of an older project would do
    await db.exec('grant all on table public.parents to authenticated')
    await expect(write()).resolves.toBeDefined()
    await applyMigration(db, '20261127100000_explicit_grants.sql')
    await applyMigration(
      db,
      '20261127120000_grant_cleanup_and_translation_time.sql',
    )
    await expect(write()).rejects.toThrow(/permission denied/)
    const check = block(
      'the marker privilege after a repair',
      (s) =>
        s.includes("'public.parents', 'language_selected_at', 'update'") &&
        s.includes("'truncate'"),
    )
    const queries = statements(check)
    expect(queries).toHaveLength(2)
    for (const query of queries)
      expect(Object.values((await db.query(query)).rows[0] as object)).toEqual([
        false,
      ])
  })
})
