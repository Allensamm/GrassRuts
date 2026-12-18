import { one } from '@/lib/relations'
import { redirect } from 'next/navigation'
import Link from '@/components/ui/Link'
import { createClient } from '@/lib/supabase/server'
import IssueCard from '@/components/issues/IssueCard'
import { reviewNotice } from '@/lib/review'
import PageIntro from '@/components/ui/PageIntro'
import { FileText, Plus } from 'lucide-react'

export default async function MyReportsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  // Get all issues the user has reported
  const { data: reports } = await supabase
    .from('reports')
    .select(
      `
      issue_id,
      created_at,
      issue:issues(
        *,
        category:categories(name, icon, slug),
        lga:lgas(name)
      )
    `,
    )
    .eq('user_id', user.id)
    .order('created_at', { ascending: false })

  const issues = (reports ?? []).flatMap((r) => {
    const issue = one(r.issue)
    return issue
      ? [{ ...issue, category: one(issue.category), lga: one(issue.lga) }]
      : []
  })

  return (
    <div className="app-content">
      <PageIntro
        eyebrow="My reports"
        title="Issues you’ve reported or backed"
        description="Track the status of everything you’ve added your voice to. You’ll get an update when any of these move to a new stage."
        action={
          <Link href="/report" className="button button-primary">
            <Plus size={18} aria-hidden="true" />
            Report an issue
          </Link>
        }
      />

      {issues.length === 0 ? (
        <div className="empty-state">
          <FileText size={28} className="mx-auto text-ink-3" aria-hidden="true" />
          <p className="mt-3 font-semibold text-ink">No reports yet</p>
          <p className="mt-1 text-sm">
            Report a new issue, or back one in your LGA, and it will appear here.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/report" className="button button-primary button-sm">
              Report an issue
            </Link>
            <Link href="/dashboard" className="button button-secondary button-sm">
              See issues in your area
            </Link>
          </div>
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-ink-2">
            <span className="mono text-ink">{issues.length}</span> issue
            {issues.length === 1 ? '' : 's'}
          </p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {issues.map((issue) => (
              <IssueCard
                key={issue.id}
                issue={issue}
                notice={reviewNotice(issue)}
              />
            ))}
          </div>
        </>
      )}
    </div>
  )
}
