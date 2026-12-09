import { defineConfig } from 'vitest/config'

// Release tooling tests (OPS-3, OPS-8): they run real Vite builds with invented values, in temporary
// directories under tests/release. No network, no secrets, and no .env file of this app is written.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/release/**/*.test.ts'],
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
})
