import { createClient } from '@/lib/supabase/server'
import { redirect, notFound } from 'next/navigation'
import Link from '@/components/ui/Link'
import { MapPin } from 'lucide-react'
import AgencyBar from '@/components/layout/AgencyBar'
import { StatusBadge } from '@/components/ui/Badge'
import CategoryIcon from '@/components/ui/CategoryIcon'
import SupportMeter from '@/components/ui/SupportMeter'
import { canAccessIssue, getGovernmentContext } from '@/lib/government'
import { formatDate, issueRef } from '@/lib/utils'
import GovResponseForm from './GovResponseForm'

export default async function GovernmentIssuePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound()
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/government')

  const context = await getGovernmentContext(supabase, user.id)
  if (!context) redirect('/government')
  const { govUser, agency } = context

  const { data: issue } = await supabase
    .from('issues')
    .select(
      `
      *,
      categories(slug, name, icon),
      lgas(name, state_id, states(name)),
      issue_updates(id, update_type, message, created_at, actor_name, government_users(full_name, department))
    `,
    )
    .eq('id', id)
    .maybeSingle()

  if (!issue) notFound()
  const lgaRow = issue.lgas as unknown as {
    name: string
    state_id: number
    states: { name: string } | null
  } | null
  if (
    !canAccessIssue(context, {
      lga_id: issue.lga_id,
      category_id: issue.category_id,
      assigned_agency_id: issue.assigned_agency_id ?? null,
      state_id: lgaRow?.state_id ?? null,
    })
  )
    notFound()

  const cat = issue.categories as unknown as {
    slug?: string
    name: string
    icon?: string
  } | null
  const lgaName = [lgaRow?.name, lgaRow?.states?.name]
    .filter(Boolean)
    .join(', ')
  const updates = (
    Array.isArray(issue.issue_updates) ? issue.issue_updates : []
  ) as unknown as {
    id: string
    update_type: string
    message: string
    created_at: string
    actor_name: string | null
    government_users: { full_name: string; department: string } | null
  }[]

  return (
    <div className="flex-1 bg-canvas">
      <AgencyBar
        name={govUser.full_name}
        department={agency?.name ?? govUser.department}
      />
      <main className="site-container py-8">
        <nav aria-label="Breadcrumb" className="breadcrumb">
          <Link href="/government/dashboard">Agency dashboard</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page" className="mono">
            {issueRef(issue.id)}
          </span>
        </nav>
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <StatusBadge status={issue.status} />
          <span className="flex items-center gap-1.5 text-[14px] text-ink-2">
            <CategoryIcon category={cat} size={15} />
            {cat?.name ?? 'Other'}
          </span>
        </div>
        <h1 className="mt-3 max-w-4xl text-[clamp(24px,2.8vw,32px)]">
          {issue.title}
        </h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14.5px] text-ink-2">
          {(issue.community || lgaName) && (
            <span className="flex items-center gap-1.5">
              <MapPin size={15} className="text-ink-3" aria-hidden="true" />
              {[issue.community, lgaName].filter(Boolean).join(', ')}
            </span>
          )}
          <span>Reported {formatDate(issue.created_at)}</span>
        </p>

        <div className="mt-6 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="min-w-0 space-y-6">
            <section className="panel" aria-labelledby="desc-heading">
              <div className="panel-header">
                <h2 id="desc-heading">What residents reported</h2>
              </div>
              <div className="panel-body">
                <p className="whitespace-pre-wrap leading-relaxed text-ink">
                  {issue.description}
                </p>
                {issue.address && (
                  <p className="mt-4 border-t border-line pt-4 text-[14px] text-ink-2">
                    <span className="font-semibold text-ink">
                      Address or landmark:
                    </span>{' '}
                    {issue.address}
                  </p>
                )}
              </div>
            </section>

            <GovResponseForm
              issueId={id}
              govUserId={govUser.id}
              currentStatus={issue.status}
            />
          </div>

          <aside className="space-y-4">
            <section className="panel" aria-labelledby="support-heading">
              <div className="panel-body">
                <h2 id="support-heading" className="eyebrow">
                  Community support
                </h2>
                <p className="mt-2 flex items-baseline gap-2">
                  <span className="text-[30px] font-semibold leading-none tabular">
                    {issue.report_count}
                  </span>
                  <span className="text-ink-2">
                    of {issue.threshold} residents
                  </span>
                </p>
                <SupportMeter
                  count={issue.report_count}
                  threshold={issue.threshold}
                  size="lg"
                  showCount={false}
                  className="mt-3"
                />
              </div>
            </section>
            <section className="panel" aria-labelledby="history-heading">
              <div className="panel-header">
                <h2 id="history-heading">Response history</h2>
              </div>
              {updates.length === 0 ? (
                <p className="panel-body text-[14px] text-ink-2">
                  No official responses yet.
                </p>
              ) : (
                <ol className="panel-body space-y-4">
                  {updates.map((update) => (
                    <li key={update.id} className="flex gap-3">
                      <span
                        className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--st-review-dot)]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[14.5px] font-semibold capitalize text-ink">
                          {update.update_type.replace('_', ' ')}
                        </p>
                        <p className="mt-0.5 text-[14px] text-ink-2">
                          {update.message}
                        </p>
                        <p className="mono mt-1 text-[12px] text-ink-3">
                          {update.actor_name ??
                            update.government_users?.full_name ??
                            'Public authority'}{' '}
                          ·{' '}
                          {formatDate(update.created_at)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <Link
              href={`/issues/${issue.id}`}
              className="text-link text-sm"
            >
              View public page
            </Link>
          </aside>
        </div>
      </main>
    </div>
  )
}
