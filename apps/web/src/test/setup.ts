import './polyfills'
import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach } from 'vitest'

// Async queries get headroom so the suite is not flaky under parallel load.
configure({ asyncUtilTimeout: 5000 })

afterEach(() => {
  cleanup()
})
