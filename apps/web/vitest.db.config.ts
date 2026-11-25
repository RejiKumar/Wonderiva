import { defineConfig } from 'vitest/config'

// DB tests run the real migrations + seed against in-process Postgres (PGlite, ADR-003). No network, no secrets.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/db/**/*.test.ts'],
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
})
