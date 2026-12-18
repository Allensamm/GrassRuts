/**
 * The review queue (migration 014). An issue is 'held' while a moderator
 * checks it and 'rejected' if they decline it; only 'published' issues are
 * public. Rows read before migration 014 have no moderation_status and are
 * treated as published, so callers can select '*' and check in code.
 */
export type ModerationStatus = 'published' | 'held' | 'rejected'

export function moderationStatus(
  row: { moderation_status?: string | null } | null | undefined,
): ModerationStatus {
  const status = row?.moderation_status
  return status === 'held' || status === 'rejected' ? status : 'published'
}

export function isPublished(
  row: { moderation_status?: string | null } | null | undefined,
): boolean {
  return moderationStatus(row) === 'published'
}

/** Short label for the reporter's own unpublished issues; null when public. */
export function reviewNotice(
  row: { moderation_status?: string | null } | null | undefined,
): string | null {
  const status = moderationStatus(row)
  if (status === 'held') return 'Only you can see this: waiting for a moderator'
  if (status === 'rejected') return 'Only you can see this: not published'
  return null
}
