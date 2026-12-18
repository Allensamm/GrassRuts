import type { User } from '@supabase/supabase-js'

// Call only with a user verified by Supabase Auth, never profile data or metadata.
export function isAdminUser(
  user: Pick<User, 'email' | 'email_confirmed_at'> | null,
  adminEmail: string | undefined,
): boolean {
  return Boolean(
    adminEmail && user?.email_confirmed_at && user.email === adminEmail,
  )
}
