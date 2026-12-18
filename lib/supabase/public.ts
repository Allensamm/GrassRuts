import 'server-only'
import { createClient } from '@supabase/supabase-js'

/**
 * Anonymous, cookie-free client for public data. Pages that use only this
 * client can be cached and served to everyone from Vercel's network. Never
 * use it for anything that depends on who is signed in.
 */
export function createPublicClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    },
  )
}
