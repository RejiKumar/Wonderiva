import { expect, it } from 'vitest'
import './index'

// I18N-3, I18N-9 A-10: the document is complete before any language has been requested, so a first
// visit whose download fails is still consistent.
it('starts with the document marked up for the built-in language', () => {
  expect(document.documentElement.lang).toBe('en')
  expect(document.documentElement.dir).toBe('ltr')
  expect(document.documentElement.style.getPropertyValue('--font-ui')).not.toBe(
    '',
  )
})
