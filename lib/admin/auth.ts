import 'server-only'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { isAdminUser } from '@/lib/admin-access'

export interface AdminUser {
  id: string
  email: string
}

/** The signed-in admin, or null. Verified with Supabase Auth on every call. */
export async function getAdmin(): Promise<AdminUser | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user?.email || !isAdminUser(user, process.env.ADMIN_EMAIL)) return null
  return { id: user.id, email: user.email }
}

/** For admin pages: send everyone else away. Call it in every page. */
export async function requireAdmin(): Promise<AdminUser> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  if (!user.email || !isAdminUser(user, process.env.ADMIN_EMAIL))
    redirect('/dashboard')
  return { id: user.id, email: user.email }
}
