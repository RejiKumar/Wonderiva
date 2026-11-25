/**
 * D12.1 fallback: `eslint-plugin-i18next` does not report under ESLint 10
 * (verified inert in every mode), so this small rule enforces the same spec
 * scenario: user-facing JSX text and human-facing attributes must be
 * translated; structural values stay allowed because only the attributes in
 * HUMAN_ATTRS are inspected.
 */

const HUMAN_ATTRS = new Set(['aria-label', 'title', 'placeholder', 'alt'])

/** No ASCII letters at all (punctuation, digits, emoji). */
const NON_TEXT = /^[^A-Za-z]+$/
/** Constant-like values such as ELEMENT_TYPES. */
const CONSTANT = /^[A-Z_]+$/

function isUserFacing(value) {
  const text = value.trim()
  if (!text) return false
  if (NON_TEXT.test(text)) return false
  if (CONSTANT.test(text)) return false
  return true
}

function literalText(value) {
  if (!value) return null
  if (value.type === 'Literal' && typeof value.value === 'string')
    return value.value
  if (
    value.type === 'JSXExpressionContainer' &&
    value.expression.type === 'Literal' &&
    typeof value.expression.value === 'string'
  )
    return value.expression.value
  return null
}

export default {
  meta: {
    type: 'problem',
    docs: {
      description:
        'disallow user-facing string literals in JSX (i18n literal gate)',
    },
    messages: {
      literal:
        'User-facing literal string — use t(...) with a locale key instead.',
    },
    schema: [],
  },
  create(context) {
    return {
      JSXText(node) {
        if (isUserFacing(node.value))
          context.report({ node, messageId: 'literal' })
      },
      JSXAttribute(node) {
        const name =
          node.name.type === 'JSXIdentifier' ? node.name.name : undefined
        if (!name || !HUMAN_ATTRS.has(name)) return
        const text = literalText(node.value)
        if (text !== null && isUserFacing(text))
          context.report({ node, messageId: 'literal' })
      },
    }
  },
}
