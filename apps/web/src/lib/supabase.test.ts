import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('supabase client factory', () => {
  it('reports unconfigured and throws when env vars are missing', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', '')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '')
    vi.resetModules()
    const mod = await import('./supabase')
    expect(mod.supabaseConfigured).toBe(false)
    expect(mod.readSupabaseEnv()).toBeNull()
    expect(() => mod.getSupabase()).toThrow(/not configured/)
  })

  it('returns a cached client when env vars are set', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'anon-test-key')
    vi.resetModules()
    const mod = await import('./supabase')
    expect(mod.supabaseConfigured).toBe(true)
    const client = mod.getSupabase()
    expect(client).toBeTruthy()
    expect(mod.getSupabase()).toBe(client)
  })
})
