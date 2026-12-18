import Link from '@/components/ui/Link'
import {
  ArrowRight,
  CheckCircle,
  CheckCircle2,
  EyeOff,
  Flag,
  MapPinOff,
  XCircle,
} from 'lucide-react'
import { requireAdmin } from '@/lib/admin/auth'
import { getAgencies, isMissingSchema, lgaLabel } from '@/lib/admin/data'
import { agencyCoversIssue } from '@/lib/agency-scope'
import { createAdminClient } from '@/lib/supabase/admin'
import { formatDate, issueRef, timeAgo } from '@/lib/utils'
import PageIntro from '@/components/ui/PageIntro'
import { StatusBadge } from '@/components/ui/Badge'
import MigrationNotice from '@/components/admin/MigrationNotice'
import { auditLabel } from '@/components/admin/AuditAction'
import { resolveFlagAction } from './actions'

export default async function AdminOverviewPage() {
  await requireAdmin()
  const db = createAdminClient()
  const issueCount = () =>
    db.from('issues').select('id', { count: 'exact', head: true })

  const [
    total,
    heldCount,
    { data: held, error: heldError },
    flaggedCount,
    high,
    review,
    awaiting,
    residents,
    { data: flagged },
    { data: escalated },
    { data: responses },
    audit,
    { agencies, missing },
  ] = await Promise.all([
    issueCount(),
    issueCount().eq('moderation_status', 'held'),
    db
      .from('issues')
      .select('id, title, community, address, moderation_note, created_at, lga:lgas(name, state:states(name))')
      .eq('moderation_status', 'held')
      .order('created_at', { ascending: true })
      .limit(6),
    issueCount().not('flagged_reason', 'is', null),
    issueCount().eq('status', 'high_priority'),
    issueCount().eq('status', 'in_review'),
    issueCount().eq('status', 'resolved'),
    db.from('users').select('id', { count: 'exact', head: true }),
    db
      .from('issues')
      .select(
        'id, title, status, report_count, flagged_reason, created_at, lga:lgas(name, state:states(name))',
      )
      .not('flagged_reason', 'is', null)
      .order('created_at', { ascending: false })
      .limit(6),
    db
      .from('issues')
      .select('*, lga:lgas(name, state:states(name))')
      .in('status', ['high_priority', 'in_review'])
      .order('report_count', { ascending: false })
      .limit(300),
    db
      .from('issue_updates')
      .select('id, update_type, message, actor_name, created_at, issue:issues(id, title)')
      .order('created_at', { ascending: false })
      .limit(6),
    db
      .from('admin_audit_log')
      .select('id, actor_email, action, target_type, target_id, created_at')
      .order('created_at', { ascending: false })
      .limit(8),
    getAgencies(),
  ])

  const activeAgencies = agencies.filter((a) => a.is_active)
  const coverages = activeAgencies.map((a) => ({
    agencyId: a.id,
    isActive: true,
    allAreas: a.covers_all_areas,
    allCategories: a.covers_all_categories,
    lgaIds: new Set(a.lgaIds),
    categoryIds: new Set(a.categoryIds),
  }))
  const gaps = missing
    ? []
    : (escalated ?? []).filter(
        (issue) =>
          !coverages.some((c) =>
            agencyCoversIssue(c, {
              lga_id: issue.lga_id,
              category_id: issue.category_id,
              assigned_agency_id: issue.assigned_agency_id ?? null,
            }),
          ),
      )

  const figure = (r: { count: number | null }) => r.count ?? 0
  const KPIS = [
    { label: 'Issues on record', value: figure(total), dot: 'var(--ink)', href: '/admin/issues' },
    { label: 'Held for review', value: figure(heldCount), dot: 'var(--st-resolved-dot)', href: '/admin/issues?review=held' },
    { label: 'Flagged for review', value: figure(flaggedCount), dot: 'var(--error)', href: '/admin/issues?flagged=1' },
    { label: 'High priority', value: figure(high), dot: 'var(--st-high-dot)', href: '/admin/issues?status=high_priority' },
    { label: 'Under review', value: figure(review), dot: 'var(--st-review-dot)', href: '/admin/issues?status=in_review' },
    { label: 'Awaiting verification', value: figure(awaiting), dot: 'var(--st-resolved-dot)', href: '/admin/issues?status=resolved' },
    { label: 'Residents', value: figure(residents), dot: 'var(--brand)', href: '/admin/residents' },
  ]

  return (
    <>
      <PageIntro
        eyebrow="Admin console"
        title="Overview"
        description="Everything on Grassruts in one place: issues that need moderation, escalated issues no agency can see, and the latest activity."
      />
      {missing && <MigrationNotice />}

      <dl className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
        {KPIS.map((k) => (
          <Link key={k.label} href={k.href} className="kpi block transition-colors hover:border-ink-3">
            <dt className="kpi-label">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: k.dot }} aria-hidden="true" />
              {k.label}
            </dt>
            <dd className="kpi-value" data-count={k.value}>
              {k.value.toLocaleString('en-NG')}
            </dd>
          </Link>
        ))}
      </dl>

      <div className="grid items-start gap-6 xl:grid-cols-2">
        <section className="panel overflow-hidden xl:col-span-2" aria-labelledby="held-heading">
          <div className="panel-header">
            <h2 id="held-heading" className="flex items-center gap-2">
              <EyeOff size={15} className="text-[var(--st-resolved-dot)]" aria-hidden="true" />
              Held for review
            </h2>
            <Link href="/admin/issues?review=held" className="text-link text-sm">
              All held reports
            </Link>
          </div>
          {isMissingSchema(heldError) ? (
            <div className="panel-body">
              <MigrationNotice feature="review" />
            </div>
          ) : !held?.length ? (
            <div className="px-6 py-10 text-center">
              <CheckCircle2 size={26} className="mx-auto text-brand" aria-hidden="true" />
              <p className="mt-3 font-semibold text-ink">No reports waiting</p>
              <p className="mt-1 text-sm text-ink-2">
                Reports whose location moderation cannot confirm wait here,
                hidden, until you publish or reject them.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {held.map((issue) => {
                const place = lgaLabel(issue.lga)
                return (
                  <li key={issue.id}>
                    <Link href={`/admin/issues/${issue.id}`} className="group block px-5 py-4 hover:bg-canvas">
                      <p className="mono text-[12px] text-ink-3">
                        {issueRef(issue.id)} · held {timeAgo(issue.created_at)}
                      </p>
                      <p className="mt-0.5 font-semibold text-ink group-hover:underline">{issue.title}</p>
                      <p className="mt-0.5 text-[13.5px] text-ink-2">
                        Says: {[issue.community, issue.address].filter(Boolean).join(', ') || 'no location given'}{' '}
                        · Account in {[place.name, place.state].filter(Boolean).join(', ')}
                      </p>
                      {issue.moderation_note && (
                        <p className="mt-2 rounded-[4px] bg-[var(--warning-bg)] px-2.5 py-1.5 text-[13.5px] text-ink-2">
                          {issue.moderation_note}
                        </p>
                      )}
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="panel overflow-hidden" aria-labelledby="flagged-heading">
          <div className="panel-header">
            <h2 id="flagged-heading" className="flex items-center gap-2">
              <Flag size={15} className="text-error" aria-hidden="true" />
              Needs moderation
            </h2>
            <Link href="/admin/issues?flagged=1" className="text-link text-sm">
              All flagged
            </Link>
          </div>
          {!flagged?.length ? (
            <div className="px-6 py-12 text-center">
              <CheckCircle2 size={26} className="mx-auto text-brand" aria-hidden="true" />
              <p className="mt-3 font-semibold text-ink">Nothing flagged</p>
              <p className="mt-1 text-sm text-ink-2">
                Issues with suspicious support patterns appear here.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {flagged.map((issue) => {
                const place = lgaLabel(issue.lga)
                return (
                  <li key={issue.id} className="px-5 py-4">
                    <p className="mono text-[12px] text-ink-3">
                      {issueRef(issue.id)} · {formatDate(issue.created_at)}
                    </p>
                    <Link href={`/admin/issues/${issue.id}`} className="mt-0.5 block font-semibold text-ink hover:underline">
                      {issue.title}
                    </Link>
                    <p className="mt-0.5 text-[13.5px] text-ink-2">
                      {[place.name, place.state].filter(Boolean).join(', ')} ·{' '}
                      {issue.report_count} reports
                    </p>
                    <p className="mt-2 rounded-[4px] bg-[var(--st-high-bg)] px-2.5 py-1.5 text-[13.5px] text-[var(--st-high-fg)]">
                      {issue.flagged_reason}
                    </p>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <form action={resolveFlagAction.bind(null, issue.id, 'genuine')}>
                        <button className="button button-secondary button-sm">
                          <CheckCircle size={14} aria-hidden="true" /> Support is genuine
                        </button>
                      </form>
                      <form action={resolveFlagAction.bind(null, issue.id, 'reject')}>
                        <button className="button button-danger button-sm">
                          <XCircle size={14} aria-hidden="true" /> Reject escalation
                        </button>
                      </form>
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="panel overflow-hidden" aria-labelledby="gaps-heading">
          <div className="panel-header">
            <h2 id="gaps-heading" className="flex items-center gap-2">
              <MapPinOff size={15} className="text-[var(--st-high-dot)]" aria-hidden="true" />
              Coverage gaps
            </h2>
            <span className="text-[12.5px] text-ink-3">
              Escalated, no agency can see them
            </span>
          </div>
          {missing ? (
            <p className="panel-body text-[14px] text-ink-2">
              Available after the database update.
            </p>
          ) : !gaps.length ? (
            <div className="px-6 py-12 text-center">
              <CheckCircle2 size={26} className="mx-auto text-brand" aria-hidden="true" />
              <p className="mt-3 font-semibold text-ink">Every escalated issue is covered</p>
              <p className="mt-1 text-sm text-ink-2">
                Each one is visible to at least one active agency.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {gaps.slice(0, 8).map((issue) => {
                const place = lgaLabel(issue.lga)
                return (
                  <li key={issue.id}>
                    <Link href={`/admin/issues/${issue.id}`} className="group flex items-center gap-4 px-5 py-3.5 hover:bg-canvas">
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold text-ink group-hover:underline">
                          {issue.title}
                        </p>
                        <p className="mt-0.5 text-[13.5px] text-ink-2">
                          <span className="mono text-[12px] text-ink-3">{issueRef(issue.id)}</span>{' '}
                          · {[place.name, place.state].filter(Boolean).join(', ')}
                        </p>
                      </div>
                      <StatusBadge status={issue.status} />
                      <span className="text-link hidden text-sm sm:inline-flex">
                        Assign <ArrowRight size={14} aria-hidden="true" />
                      </span>
                    </Link>
                  </li>
                )
              })}
              {gaps.length > 8 && (
                <li className="px-5 py-3 text-[13.5px] text-ink-2">
                  And {gaps.length - 8} more. Onboard an agency for these areas,
                  or assign issues one by one.
                </li>
              )}
            </ul>
          )}
        </section>

        <section className="panel overflow-hidden" aria-labelledby="responses-heading">
          <div className="panel-header">
            <h2 id="responses-heading">Latest agency responses</h2>
            <Link href="/admin/activity" className="text-link text-sm">
              Activity log
            </Link>
          </div>
          {!responses?.length ? (
            <p className="panel-body text-[14px] text-ink-2">No agency responses yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {responses.map((r) => {
                const issue = (Array.isArray(r.issue) ? r.issue[0] : r.issue) as { id: string; title: string } | null
                return (
                  <li key={r.id} className="px-5 py-3.5">
                    <p className="flex flex-wrap items-center gap-x-2 text-[13px] text-ink-3">
                      <span className="font-semibold text-ink">{r.actor_name ?? 'Agency'}</span>
                      <span className="capitalize">{r.update_type.replace('_', ' ')}</span>
                      <span>· {timeAgo(r.created_at)}</span>
                    </p>
                    {issue && (
                      <Link href={`/admin/issues/${issue.id}`} className="mt-0.5 block truncate text-[14.5px] font-medium text-ink hover:underline">
                        {issue.title}
                      </Link>
                    )}
                    <p className="mt-0.5 line-clamp-2 text-[13.5px] text-ink-2">{r.message}</p>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <section className="panel overflow-hidden" aria-labelledby="audit-heading">
          <div className="panel-header">
            <h2 id="audit-heading">Recent admin activity</h2>
            <Link href="/admin/activity" className="text-link text-sm">
              View all
            </Link>
          </div>
          {isMissingSchema(audit.error) ? (
            <p className="panel-body text-[14px] text-ink-2">Available after the database update.</p>
          ) : !audit.data?.length ? (
            <p className="panel-body text-[14px] text-ink-2">No admin changes recorded yet.</p>
          ) : (
            <ul className="divide-y divide-line">
              {audit.data.map((a) => (
                <li key={a.id} className="flex items-center gap-3 px-5 py-3 text-[14px]">
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-medium text-ink">{auditLabel(a.action)}</span>
                    {a.target_type === 'issue' && a.target_id && (
                      <span className="mono text-[12.5px] text-ink-3"> {issueRef(a.target_id)}</span>
                    )}
                  </span>
                  <span className="mono shrink-0 text-[12px] text-ink-3">{timeAgo(a.created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  )
}
