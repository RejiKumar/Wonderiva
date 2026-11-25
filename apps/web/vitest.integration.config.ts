import { defineConfig } from 'vitest/config'

// Separate from the unit/component suite (vite.config.ts): these tests talk to
// a real Supabase project, so they run in Node and are invoked explicitly via
// `npm run test:integration` (task 4.1), never as part of `npm run check`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
})
