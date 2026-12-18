'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { z } from 'zod'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { getAdmin } from '@/lib/admin/auth'
import { recordAudit } from '@/lib/admin/audit'
import { isMissingSchema, UUID_RE } from '@/lib/admin/data'
import { parseCoverageForm } from '@/lib/agency-scope'
import { issueRef } from '@/lib/utils'

export type FormState = {
  ok: boolean
  message?: string
  fieldErrors?: Record<string, string>
  agencyId?: string
  /** One-time set-password link for a staff member. Shown once, never stored. */
  invite?: { email: string; link: string }
} | null

const SESSION_EXPIRED: FormState = {
  ok: false,
  message: 'Your admin session has ended. Sign in again to continue.',
}
const NEEDS_MIGRATION: FormState = {
  ok: false,
  message:
    'The database is missing the agency tables. Apply supabase/migrations/013_agency_coverage_and_admin.sql, then try again.',
}

const STATUSES = [
  'pending',
  'high_priority',
  'in_review',
  'resolved',
  'verified',
] as const

const id = z.string().regex(UUID_RE, 'Invalid id')
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Keep this under ${max} characters`)
    .transform((v) => v || null)

function fields(form: FormData, names: string[]) {
  return Object.fromEntries(
    names.map((name) => [name, String(form.get(name) ?? '')]),
  )
}

function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {}
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? 'form')
    out[key] ??= issue.message
  }
  return out
}

function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
}

function setPasswordLink(hashedToken: string, type: 'invite' | 'recovery') {
  const url = new URL('/api/auth/confirm', appUrl())
  url.searchParams.set('token_hash', hashedToken)
  url.searchParams.set('type', type)
  url.searchParams.set('next', '/reset-password')
  return url.toString()
}

// ── Agencies ────────────────────────────────────────────────────────────

const agencySchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Enter the agency’s name')
    .max(160, 'Keep the name under 160 characters'),
  sector: optionalText(160),
  contact_email: z
    .string()
    .trim()
    .max(255)
    .refine(
      (v) => !v || z.string().email().safeParse(v).success,
      'Enter a valid email address',
    )
    .transform((v) => v.toLowerCase() || null),
  contact_phone: optionalText(40),
  notes: optionalText(2000),
})

const staffSchema = z.object({
  staff_name: z.string().trim().min(2, 'Enter the staff member’s name').max(255),
  staff_email: z
    .string()
    .trim()
    .toLowerCase()
    .email('Enter a valid work email address')
    .max(255),
  staff_role: optionalText(100),
})

function coverageErrors(form: FormData) {
  const coverage = parseCoverageForm(form)
  const errors: Record<string, string> = {}
  if (!coverage.allAreas && !coverage.lgaIds.length)
    errors.areas = 'Choose at least one LGA, or choose all of Nigeria'
  if (!coverage.allCategories && !coverage.categoryIds.length)
    errors.categories = 'Choose at least one category, or choose all categories'
  return { coverage, errors }
}

async function createStaffAccount(
  agency: { id: string; name: string },
  input: { staff_name: string; staff_email: string; staff_role: string | null },
): Promise<{ link: string } | { error: string }> {
  const db = createAdminClient()
  const email = input.staff_email
  const { data: existing } = await db
    .from('government_users')
    .select('id')
    .eq('email', email)
    .maybeSingle()
  if (existing)
    return { error: 'This email already belongs to an agency staff account.' }

  const { data, error } = await db.auth.admin.generateLink({
    type: 'invite',
    email,
    options: { data: { full_name: input.staff_name } },
  })
  if (error || !data?.user || !data.properties?.hashed_token) {
    const taken = /already|registered|exists/i.test(error?.message ?? '')
    return {
      error: taken
        ? 'This email already has a Grassruts account. Use the person’s work email instead.'
        : 'The sign-in account could not be created. Try again.',
    }
  }

  const { error: insertError } = await db.from('government_users').insert({
    email,
    full_name: input.staff_name,
    role: input.staff_role,
    department: agency.name,
    agency_id: agency.id,
    auth_user_id: data.user.id,
    is_active: true,
  })
  if (insertError) {
    await db.auth.admin.deleteUser(data.user.id)
    return { error: 'The staff account could not be saved. Try again.' }
  }
  return { link: setPasswordLink(data.properties.hashed_token, 'invite') }
}

export async function createAgencyAction(
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED

  const parsed = agencySchema.safeParse(
    fields(form, ['name', 'sector', 'contact_email', 'contact_phone', 'notes']),
  )
  const { coverage, errors } = coverageErrors(form)
  const staffRaw = fields(form, ['staff_name', 'staff_email', 'staff_role'])
  const wantsStaff = Boolean(staffRaw.staff_email.trim() || staffRaw.staff_name.trim())
  const staff = wantsStaff ? staffSchema.safeParse(staffRaw) : null

  const allErrors = {
    ...(parsed.success ? {} : fieldErrors(parsed.error)),
    ...errors,
    ...(staff && !staff.success ? fieldErrors(staff.error) : {}),
  }
  if (!parsed.success || Object.keys(allErrors).length)
    return {
      ok: false,
      message: 'Check the highlighted fields.',
      fieldErrors: allErrors,
    }

  const db = createAdminClient()
  const { data: agency, error } = await db
    .from('agencies')
    .insert({ ...parsed.data, is_active: true })
    .select('id, name')
    .single()
  if (error?.code === '23505')
    return {
      ok: false,
      message: 'Check the highlighted fields.',
      fieldErrors: { name: 'An agency with this name already exists' },
    }
  if (isMissingSchema(error)) return NEEDS_MIGRATION
  if (error || !agency)
    return { ok: false, message: 'The agency could not be saved. Try again.' }

  const { error: coverageError } = await db.rpc('set_agency_coverage', {
    p_agency_id: agency.id,
    p_all_areas: coverage.allAreas,
    p_lga_ids: coverage.lgaIds,
    p_all_categories: coverage.allCategories,
    p_category_ids: coverage.categoryIds,
  })
  if (coverageError) {
    await db.from('agencies').delete().eq('id', agency.id)
    return {
      ok: false,
      message: 'The agency’s coverage could not be saved, so nothing was created.',
    }
  }

  await recordAudit(actor, 'agency.created', { type: 'agency', id: agency.id }, {
    name: agency.name,
    all_areas: coverage.allAreas,
    lgas: coverage.lgaIds.length,
    all_categories: coverage.allCategories,
    categories: coverage.categoryIds,
  })

  let invite: { email: string; link: string } | undefined
  let message = `${agency.name} is onboarded.`
  if (staff?.success) {
    const result = await createStaffAccount(agency, staff.data)
    if ('link' in result) {
      invite = { email: staff.data.staff_email, link: result.link }
      await recordAudit(actor, 'staff.created', { type: 'agency', id: agency.id }, {
        email: staff.data.staff_email,
      })
    } else {
      message = `${agency.name} is onboarded, but the staff account was not created: ${result.error}`
    }
  }

  revalidatePath('/admin/agencies')
  revalidatePath('/admin')
  return { ok: true, agencyId: agency.id, message, invite }
}

export async function updateAgencyAction(
  agencyId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!id.safeParse(agencyId).success)
    return { ok: false, message: 'Agency not found.' }

  const parsed = agencySchema.safeParse(
    fields(form, ['name', 'sector', 'contact_email', 'contact_phone', 'notes']),
  )
  const { coverage, errors } = coverageErrors(form)
  if (!parsed.success || Object.keys(errors).length)
    return {
      ok: false,
      message: 'Check the highlighted fields.',
      fieldErrors: {
        ...(parsed.success ? {} : fieldErrors(parsed.error)),
        ...errors,
      },
    }

  const db = createAdminClient()
  const { error } = await db
    .from('agencies')
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq('id', agencyId)
  if (error?.code === '23505')
    return {
      ok: false,
      message: 'Check the highlighted fields.',
      fieldErrors: { name: 'An agency with this name already exists' },
    }
  if (error) return { ok: false, message: 'Changes could not be saved.' }

  const { error: coverageError } = await db.rpc('set_agency_coverage', {
    p_agency_id: agencyId,
    p_all_areas: coverage.allAreas,
    p_lga_ids: coverage.lgaIds,
    p_all_categories: coverage.allCategories,
    p_category_ids: coverage.categoryIds,
  })
  if (coverageError)
    return {
      ok: false,
      message: 'Details were saved, but the coverage could not be updated.',
    }

  await recordAudit(actor, 'agency.updated', { type: 'agency', id: agencyId }, {
    name: parsed.data.name,
    all_areas: coverage.allAreas,
    lgas: coverage.lgaIds.length,
    all_categories: coverage.allCategories,
    categories: coverage.categoryIds,
  })
  revalidatePath(`/admin/agencies/${agencyId}`)
  revalidatePath('/admin/agencies')
  return { ok: true, message: 'Agency details and coverage saved.' }
}

export async function setAgencyActiveAction(agencyId: string, active: boolean) {
  const actor = await getAdmin()
  if (!actor) redirect('/login')
  if (!id.safeParse(agencyId).success) return
  await createAdminClient()
    .from('agencies')
    .update({ is_active: active, updated_at: new Date().toISOString() })
    .eq('id', agencyId)
  await recordAudit(
    actor,
    active ? 'agency.reactivated' : 'agency.deactivated',
    { type: 'agency', id: agencyId },
  )
  revalidatePath(`/admin/agencies/${agencyId}`)
  revalidatePath('/admin/agencies')
}

export async function addStaffAction(
  agencyId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!id.safeParse(agencyId).success)
    return { ok: false, message: 'Agency not found.' }
  const staff = staffSchema.safeParse(
    fields(form, ['staff_name', 'staff_email', 'staff_role']),
  )
  if (!staff.success)
    return {
      ok: false,
      message: 'Check the highlighted fields.',
      fieldErrors: fieldErrors(staff.error),
    }
  const { data: agency } = await createAdminClient()
    .from('agencies')
    .select('id, name')
    .eq('id', agencyId)
    .maybeSingle()
  if (!agency) return { ok: false, message: 'Agency not found.' }

  const result = await createStaffAccount(agency, staff.data)
  if ('error' in result) return { ok: false, message: result.error }
  await recordAudit(actor, 'staff.created', { type: 'agency', id: agencyId }, {
    email: staff.data.staff_email,
  })
  revalidatePath(`/admin/agencies/${agencyId}`)
  return {
    ok: true,
    message: `Account created for ${staff.data.staff_email}.`,
    invite: { email: staff.data.staff_email, link: result.link },
  }
}

export async function staffLinkAction(staffId: string): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!id.safeParse(staffId).success)
    return { ok: false, message: 'Staff account not found.' }
  const db = createAdminClient()
  const { data: staff } = await db
    .from('government_users')
    .select('id, email, agency_id, is_active')
    .eq('id', staffId)
    .maybeSingle()
  if (!staff) return { ok: false, message: 'Staff account not found.' }
  if (!staff.is_active)
    return { ok: false, message: 'Reactivate this account first.' }
  const { data, error } = await db.auth.admin.generateLink({
    type: 'recovery',
    email: staff.email,
  })
  if (error || !data?.properties?.hashed_token)
    return {
      ok: false,
      message:
        'A link could not be created. The account may not have a sign-in yet.',
    }
  await recordAudit(actor, 'staff.link_created', {
    type: 'agency',
    id: staff.agency_id,
  }, { email: staff.email })
  return {
    ok: true,
    invite: {
      email: staff.email,
      link: setPasswordLink(data.properties.hashed_token, 'recovery'),
    },
  }
}

export async function setStaffActiveAction(staffId: string, active: boolean) {
  const actor = await getAdmin()
  if (!actor) redirect('/login')
  if (!id.safeParse(staffId).success) return
  const { data } = await createAdminClient()
    .from('government_users')
    .update({ is_active: active })
    .eq('id', staffId)
    .select('agency_id, email')
    .maybeSingle()
  await recordAudit(
    actor,
    active ? 'staff.reactivated' : 'staff.deactivated',
    { type: 'agency', id: data?.agency_id },
    { email: data?.email },
  )
  if (data?.agency_id) revalidatePath(`/admin/agencies/${data.agency_id}`)
}

// ── Issues ──────────────────────────────────────────────────────────────

function revalidateIssue(issueId: string) {
  revalidatePath(`/admin/issues/${issueId}`)
  revalidatePath('/admin/issues')
  revalidatePath('/admin')
  revalidatePath(`/issues/${issueId}`)
}

export async function setIssueStatusAction(
  issueId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  const parsed = z
    .object({
      status: z.enum(STATUSES, 'Choose a status'),
      note: z.string().trim().max(500, 'Keep the note under 500 characters'),
    })
    .safeParse(fields(form, ['status', 'note']))
  if (!id.safeParse(issueId).success)
    return { ok: false, message: 'Issue not found.' }
  if (!parsed.success)
    return { ok: false, fieldErrors: fieldErrors(parsed.error) }

  const db = createAdminClient()
  const { data: current } = await db
    .from('issues')
    .select('status, escalated_at')
    .eq('id', issueId)
    .maybeSingle()
  if (!current) return { ok: false, message: 'Issue not found.' }
  const { status, note } = parsed.data
  if (status === current.status)
    return { ok: true, message: 'The status is unchanged.' }

  const now = new Date().toISOString()
  const update: Record<string, string | null> = { status, updated_at: now }
  if (status === 'high_priority' && !current.escalated_at)
    update.escalated_at = now
  if (status === 'resolved') {
    update.resolved_at = now
    update.verified_at = null
  }
  if (status === 'verified') update.verified_at = now
  if (status === 'pending' || status === 'high_priority' || status === 'in_review') {
    update.resolved_at = null
    update.verified_at = null
  }
  const { error } = await db.from('issues').update(update).eq('id', issueId)
  if (error) return { ok: false, message: 'The status could not be changed.' }

  await recordAudit(actor, 'issue.status_changed', { type: 'issue', id: issueId }, {
    from: current.status,
    to: status,
    note: note || null,
  })
  revalidateIssue(issueId)
  return { ok: true, message: 'Status updated.' }
}

export async function assignIssueAction(
  issueId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!id.safeParse(issueId).success)
    return { ok: false, message: 'Issue not found.' }
  const raw = String(form.get('agency_id') ?? '')
  if (raw && !id.safeParse(raw).success)
    return { ok: false, message: 'Choose an agency from the list.' }

  const { error } = await createAdminClient()
    .from('issues')
    .update({ assigned_agency_id: raw || null })
    .eq('id', issueId)
  if (isMissingSchema(error)) return NEEDS_MIGRATION
  if (error) return { ok: false, message: 'The assignment could not be saved.' }

  await recordAudit(
    actor,
    raw ? 'issue.assigned' : 'issue.unassigned',
    { type: 'issue', id: issueId },
    { agency_id: raw || null },
  )
  revalidateIssue(issueId)
  return {
    ok: true,
    message: raw ? 'Issue assigned.' : 'Assignment removed.',
  }
}

export async function resolveFlagAction(
  issueId: string,
  decision: 'genuine' | 'reject',
) {
  const actor = await getAdmin()
  if (!actor) redirect('/login')
  if (!id.safeParse(issueId).success) return
  const update =
    decision === 'genuine'
      ? { status: 'high_priority', flagged_reason: null }
      : { status: 'pending', flagged_reason: null }
  await createAdminClient().from('issues').update(update).eq('id', issueId)
  await recordAudit(
    actor,
    decision === 'genuine' ? 'issue.flag_cleared' : 'issue.escalation_rejected',
    { type: 'issue', id: issueId },
  )
  revalidateIssue(issueId)
}

// ── Review queue (migration 014) ────────────────────────────────────────

const NEEDS_REVIEW_MIGRATION: FormState = {
  ok: false,
  message:
    'The database is missing the review queue. Apply supabase/migrations/014_report_review_queue.sql, then try again.',
}

/** Make a held or rejected issue public. The reporter is notified. */
export async function publishIssueAction(
  issueId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!id.safeParse(issueId).success)
    return { ok: false, message: 'Issue not found.' }
  const note = z
    .string()
    .trim()
    .max(500, 'Keep the note under 500 characters')
    .safeParse(String(form.get('note') ?? ''))
  if (!note.success) return { ok: false, fieldErrors: fieldErrors(note.error) }

  const db = createAdminClient()
  const { data: current } = await db
    .from('issues')
    .select('*')
    .eq('id', issueId)
    .maybeSingle()
  if (!current) return { ok: false, message: 'Issue not found.' }
  if (!('moderation_status' in current)) return NEEDS_REVIEW_MIGRATION
  if (current.moderation_status === 'published')
    return { ok: true, message: 'This issue is already public.' }

  const { data: changed, error } = await db
    .from('issues')
    .update({
      moderation_status: 'published',
      moderation_note: null,
      moderated_at: new Date().toISOString(),
    })
    .eq('id', issueId)
    .eq('moderation_status', current.moderation_status)
    .select('id')
  if (error) return { ok: false, message: 'The issue could not be published.' }
  if (!changed?.length)
    return { ok: false, message: 'Someone else just decided this. Reload the page.' }

  await recordAudit(actor, 'issue.published', { type: 'issue', id: issueId }, {
    from: current.moderation_status,
    to: 'published',
    held_reason: current.moderation_note ?? null,
    note: note.data || null,
  })
  revalidateIssue(issueId)
  return { ok: true, message: 'Published. The reporter has been told.' }
}

/**
 * Decline a held issue, or take a published one down. Either way it is
 * hidden from everyone but its reporter, who sees the reason.
 */
export async function rejectIssueAction(
  issueId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!id.safeParse(issueId).success)
    return { ok: false, message: 'Issue not found.' }
  const parsed = z
    .object({
      reason: z
        .string()
        .trim()
        .min(10, 'Tell the reporter why, in at least 10 characters')
        .max(500, 'Keep the reason under 500 characters'),
    })
    .safeParse(fields(form, ['reason']))
  if (!parsed.success)
    return { ok: false, fieldErrors: fieldErrors(parsed.error) }

  const db = createAdminClient()
  const { data: current } = await db
    .from('issues')
    .select('*')
    .eq('id', issueId)
    .maybeSingle()
  if (!current) return { ok: false, message: 'Issue not found.' }
  if (!('moderation_status' in current)) return NEEDS_REVIEW_MIGRATION
  if (current.moderation_status === 'rejected')
    return { ok: true, message: 'This issue is already hidden.' }

  const { data: changed, error } = await db
    .from('issues')
    .update({
      moderation_status: 'rejected',
      moderation_note: parsed.data.reason,
      moderated_at: new Date().toISOString(),
    })
    .eq('id', issueId)
    .eq('moderation_status', current.moderation_status)
    .select('id')
  if (error) return { ok: false, message: 'The decision could not be saved.' }
  if (!changed?.length)
    return { ok: false, message: 'Someone else just decided this. Reload the page.' }

  await recordAudit(actor, 'issue.rejected', { type: 'issue', id: issueId }, {
    from: current.moderation_status,
    to: 'rejected',
    held_reason: current.moderation_note ?? null,
    note: parsed.data.reason,
  })
  revalidateIssue(issueId)
  return {
    ok: true,
    message:
      current.moderation_status === 'held'
        ? 'Rejected. The reporter has been told why.'
        : 'Hidden from the public. The reporter has been told why.',
  }
}

export async function updateIssueContentAction(
  issueId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!id.safeParse(issueId).success)
    return { ok: false, message: 'Issue not found.' }
  const parsed = z
    .object({
      title: z.string().trim().min(10, 'Use at least 10 characters').max(150),
      description: z
        .string()
        .trim()
        .min(20, 'Use at least 20 characters')
        .max(1000, 'Keep it under 1,000 characters'),
      community: optionalText(150),
      address: optionalText(300),
    })
    .safeParse(fields(form, ['title', 'description', 'community', 'address']))
  if (!parsed.success)
    return {
      ok: false,
      message: 'Check the highlighted fields.',
      fieldErrors: fieldErrors(parsed.error),
    }
  const db = createAdminClient()
  const { data: before } = await db
    .from('issues')
    .select('title')
    .eq('id', issueId)
    .maybeSingle()
  const { error } = await db
    .from('issues')
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq('id', issueId)
  if (error) return { ok: false, message: 'Changes could not be saved.' }
  await recordAudit(actor, 'issue.edited', { type: 'issue', id: issueId }, {
    previous_title: before?.title ?? null,
  })
  revalidateIssue(issueId)
  return { ok: true, message: 'Issue text saved.' }
}

export async function deleteIssueAction(
  issueId: string,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!id.safeParse(issueId).success)
    return { ok: false, message: 'Issue not found.' }
  const expected = issueRef(issueId)
  if (String(form.get('confirm') ?? '').trim().toUpperCase() !== expected)
    return {
      ok: false,
      fieldErrors: { confirm: `Type ${expected} to confirm` },
    }
  const db = createAdminClient()
  const { data: issue } = await db
    .from('issues')
    .select('title, lga_id')
    .eq('id', issueId)
    .maybeSingle()
  const { error } = await db.from('issues').delete().eq('id', issueId)
  if (error) return { ok: false, message: 'The issue could not be deleted.' }
  await recordAudit(actor, 'issue.deleted', { type: 'issue', id: issueId }, {
    ref: expected,
    title: issue?.title ?? null,
    lga_id: issue?.lga_id ?? null,
  })
  revalidatePath('/admin/issues')
  revalidatePath('/admin')
  redirect('/admin/issues?deleted=1')
}

// ── Categories ──────────────────────────────────────────────────────────

export async function updateCategoryAction(
  categoryId: number,
  _prev: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await getAdmin()
  if (!actor) return SESSION_EXPIRED
  if (!Number.isSafeInteger(categoryId))
    return { ok: false, message: 'Category not found.' }
  const parsed = z
    .object({
      name: z.string().trim().min(2, 'Enter a name').max(100),
      government_body: optionalText(255),
    })
    .safeParse(fields(form, ['name', 'government_body']))
  if (!parsed.success)
    return { ok: false, fieldErrors: fieldErrors(parsed.error) }
  const { error } = await createAdminClient()
    .from('categories')
    .update(parsed.data)
    .eq('id', categoryId)
  if (error) return { ok: false, message: 'Changes could not be saved.' }
  await recordAudit(
    actor,
    'category.updated',
    { type: 'category', id: categoryId },
    parsed.data,
  )
  revalidatePath('/admin/categories')
  revalidatePath('/')
  return { ok: true, message: 'Saved.' }
}

// ── Session ─────────────────────────────────────────────────────────────

export async function adminSignOutAction() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
