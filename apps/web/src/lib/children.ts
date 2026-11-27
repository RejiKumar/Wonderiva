import type { SupabaseClient } from '@supabase/supabase-js'
import {
  validateChildProfile,
  type ChildProfile,
  type ChildProfileInput,
} from './types'

export const DUPLICATE_NICKNAME_ERROR =
  'A profile with this nickname already exists.'

export interface ChildResult {
  ok: boolean
  /** Text written by this app only. Database errors carry no message: the screen shows its own words. */
  message?: string
  profile?: ChildProfile
}

export async function listChildren(
  client: SupabaseClient,
  parentId: string,
): Promise<ChildProfile[]> {
  const { data, error } = await client
    .from('children')
    .select('*')
    .eq('parent_id', parentId)
    .order('created_at')
  if (error) throw new Error(error.message)
  return (data ?? []) as ChildProfile[]
}

export async function createChild(
  client: SupabaseClient,
  parentId: string,
  input: ChildProfileInput,
): Promise<ChildResult> {
  const invalid = validateChildProfile(input)
  if (invalid) return { ok: false, message: invalid }
  const { data, error } = await client
    .from('children')
    .insert({
      parent_id: parentId,
      nickname: input.nickname.trim(),
      age_range: input.ageRange,
    })
    .select()
    .single()
  if (error) {
    if (error.code === '23505')
      return { ok: false, message: DUPLICATE_NICKNAME_ERROR }
    return { ok: false }
  }
  return { ok: true, profile: data as ChildProfile }
}

export async function deleteChild(
  client: SupabaseClient,
  id: string,
): Promise<ChildResult> {
  const { error } = await client.from('children').delete().eq('id', id)
  if (error) return { ok: false }
  return { ok: true }
}
