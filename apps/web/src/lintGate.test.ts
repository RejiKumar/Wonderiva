import { ESLint } from 'eslint'
import { describe, expect, it } from 'vitest'

const eslint = new ESLint({ overrideConfigFile: 'eslint.config.js' })

async function lint(code: string) {
  const results = await eslint.lintText(code, { filePath: 'src/fixture.tsx' })
  return results[0]!.messages
}

const RULE = 'local/no-literal-string'
const TIMEOUT = 120_000

describe('i18n literal-string lint gate', () => {
  it(
    'flags a user-facing literal in JSX text',
    async () => {
      const messages = await lint('export const C = () => <p>Hello world</p>\n')
      expect(messages.map((m) => m.ruleId)).toContain(RULE)
    },
    TIMEOUT,
  )

  it(
    'flags a literal human-facing attribute',
    async () => {
      const messages = await lint(
        'export const C = (p: { l: string }) => <img alt="cat" src={p.l} />\n',
      )
      expect(messages.map((m) => m.ruleId)).toContain(RULE)
    },
    TIMEOUT,
  )

  it(
    'allows translated text and structural attributes',
    async () => {
      const code =
        'export const C = (p: { t: (k: string) => string }) => <button data-testid="x" type="button" aria-label={p.t(\'a\')}>{p.t(\'b\')}</button>\n'
      const messages = await lint(code)
      expect(messages.filter((m) => m.ruleId === RULE)).toHaveLength(0)
    },
    TIMEOUT,
  )
})
