import { createClient, type SupabaseClient } from '@supabase/supabase-js'

export function readSupabaseEnv(): { url: string; anonKey: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
  if (!url || !anonKey) return null
  return { url, anonKey }
}

export const supabaseConfigured = readSupabaseEnv() !== null

let cached: SupabaseClient | null = null

export function getSupabase(): SupabaseClient {
  if (!cached) {
    const env = readSupabaseEnv()
    if (!env)
      throw new Error(
        'Supabase is not configured: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY (see .env.example).',
      )
    cached = createClient(env.url, env.anonKey, {
      auth: { persistSession: true, storage: window.localStorage },
    })
  }
  return cached
}
