import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { canAccessIssue, getGovernmentContext } from '@/lib/government'
import { one } from '@/lib/relations'
import { isPublished } from '@/lib/review'
import { z } from 'zod'

const schema = z.object({
  update_type: z.enum(['acknowledged', 'in_progress', 'resolved', 'rejected']),
  message: z
    .string()
    .min(10, 'Message must be at least 10 characters')
    .max(1000),
})

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: issueId } = await params
    if (!/^[0-9a-f-]{36}$/i.test(issueId))
      return NextResponse.json({ error: 'Issue not found' }, { status: 404 })
    const supabase = await createClient()

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user)
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const context = await getGovernmentContext(supabase, user.id)
    if (!context)
      return NextResponse.json({ error: 'Access denied.' }, { status: 403 })

    const body = await request.json()
    const { update_type, message } = schema.parse(body)

    const admin = createAdminClient()
    const { data: issue } = await admin
      .from('issues')
      .select('*, lga:lgas(state_id)')
      .eq('id', issueId)
      .maybeSingle()
    if (
      !issue ||
      !isPublished(issue) ||
      !canAccessIssue(context, {
        lga_id: issue.lga_id,
        category_id: issue.category_id,
        assigned_agency_id: issue.assigned_agency_id ?? null,
        state_id: one(issue.lga as { state_id: number } | null)?.state_id ?? null,
      })
    )
      return NextResponse.json({ error: 'Issue not found' }, { status: 404 })

    const { error } = await admin.rpc('record_authority_update', {
      p_issue_id: issueId,
      p_status:
        update_type === 'resolved'
          ? 'resolved'
          : update_type === 'in_progress'
            ? 'in_review'
            : null,
      p_update_type: update_type,
      p_message: message,
      p_actor:
        context.agency?.name ||
        context.govUser.department ||
        'Public authority',
      p_api_key_id: null,
      p_government_user_id: context.govUser.id,
    })
    if (error?.code === '42501')
      return NextResponse.json(
        { error: 'This issue is outside your agency’s coverage.' },
        { status: 403 },
      )
    if (error)
      return NextResponse.json(
        { error: 'The update could not be saved.' },
        { status: 503 },
      )
    return NextResponse.json({ success: true })
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 },
      )
    }
    return NextResponse.json(
      { error: 'Something went wrong.' },
      { status: 500 },
    )
  }
}
