import 'server-only'
import { createAdminClient } from '@/lib/supabase/admin'
import type { AdminUser } from './auth'

/** Append to the admin audit log. Never blocks the action it records. */
export async function recordAudit(
  actor: AdminUser,
  action: string,
  target: { type: string; id?: string | number | null },
  details: Record<string, unknown> = {},
) {
  const { error } = await createAdminClient()
    .from('admin_audit_log')
    .insert({
      actor_email: actor.email,
      action,
      target_type: target.type,
      target_id: target.id == null ? null : String(target.id),
      details,
    })
  if (error) console.error('Admin audit log write failed:', error.code)
}
