import { createClient } from '@supabase/supabase-js'

const configuredUrl = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

function isValidSupabaseUrl(value: string | undefined): value is string {
  if (!value) return false

  try {
    const url = new URL(value.trim())
    return /^https?:\/\//i.test(value.trim()) && Boolean(url.hostname)
  } catch {
    return false
  }
}

const url = isValidSupabaseUrl(configuredUrl) ? configuredUrl.trim() : null

if (configuredUrl && !url) {
  console.error('Invalid VITE_SUPABASE_URL. Set it to the full Supabase project URL.')
}

export const supabase = url && anonKey ? createClient(url, anonKey) : null
