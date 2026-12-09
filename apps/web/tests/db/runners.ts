import type { PGlite } from '@electric-sql/pglite'

// The ways a SQL editor or psql may run a script a person pastes or passes in. A script that changes data
// must be safe in every one of them, not only when it is sent whole and stops at the first error.

/** Splits a script at its top-level semicolons (quotes, dollar quotes and comments are respected). */
export function statements(sql: string): string[] {
  const out: string[] = []
  const token =
    /--[^\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|(\$[A-Za-z_]*\$)[\s\S]*?\1|;|[\s\S]/g
  let text = ''
  let code = ''
  for (const [part] of sql.replaceAll('\r\n', '\n').matchAll(token)) {
    if (part === ';') {
      if (code.trim()) out.push(`${text.trim()};`)
      text = code = ''
      continue
    }
    text += part
    if (!part.startsWith('--') && !part.startsWith('/*')) code += part
  }
  if (code.trim()) out.push(text.trim())
  return out
}

const attempt = async (db: PGlite, sql: string) => {
  try {
    await db.exec(sql)
    return null
  } catch (e) {
    return e as Error
  }
}
const isControl = (statement: string, words: string) =>
  new RegExp(`^(?:\\s|--[^\\n]*\\n)*(?:${words})\\b`, 'i').test(statement)

export type Runner = (
  db: PGlite,
  sql: string,
  afterEach?: () => Promise<void>,
) => Promise<void>

export const RUNNERS: Record<string, Runner> = {
  'sent whole': async (db, sql) => {
    await attempt(db, sql)
    await db.exec('rollback')
  },
  'statement by statement, errors ignored': async (db, sql) => {
    for (const s of statements(sql)) await attempt(db, s)
    await db.exec('rollback') // the session ends
  },
  // every statement commits on its own; also covers a run that stops after any of them
  'a new session for every statement, errors ignored': async (
    db,
    sql,
    afterEach,
  ) => {
    for (const s of statements(sql)) {
      await attempt(db, s)
      await db.exec('rollback')
      await db.exec('discard all')
      await afterEach?.()
    }
  },
  // psql ON_ERROR_ROLLBACK=on: a savepoint around each statement of a transaction
  'ON_ERROR_ROLLBACK=on': async (db, sql) => {
    let open = false
    for (const s of statements(sql)) {
      if (isControl(s, 'begin|start')) open = true
      if (isControl(s, 'begin|start|commit|end|rollback')) {
        if (!isControl(s, 'begin|start')) open = false
        await attempt(db, s)
        continue
      }
      if (open) await db.exec('savepoint runner')
      const failed = await attempt(db, s)
      if (open)
        await db.exec(
          failed ? 'rollback to savepoint runner' : 'release savepoint runner',
        )
    }
    await db.exec('rollback')
  },
}

export const RUNNER_NAMES = Object.keys(RUNNERS)
