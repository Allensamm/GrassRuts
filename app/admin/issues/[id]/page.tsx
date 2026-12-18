import Image from 'next/image'
import Link from '@/components/ui/Link'
import { notFound } from 'next/navigation'
import {
  CheckCircle,
  ExternalLink,
  EyeOff,
  Flag,
  MapPin,
  XCircle,
} from 'lucide-react'
import { requireAdmin } from '@/lib/admin/auth'
import { getAgencies, isMissingSchema, UUID_RE } from '@/lib/admin/data'
import { agencyCoversIssue } from '@/lib/agency-scope'
import { createAdminClient } from '@/lib/supabase/admin'
import { one } from '@/lib/relations'
import { moderationStatus } from '@/lib/review'
import { formatDate, issueRef, timeAgo } from '@/lib/utils'
import { StatusBadge } from '@/components/ui/Badge'
import CategoryIcon from '@/components/ui/CategoryIcon'
import SupportMeter from '@/components/ui/SupportMeter'
import MigrationNotice from '@/components/admin/MigrationNotice'
import { auditLabel } from '@/components/admin/AuditAction'
import {
  AssignForm,
  ContentForm,
  DeleteIssueForm,
  HideIssueForm,
  ReviewForms,
  StatusForm,
} from '@/components/admin/IssueForms'
import {
  assignIssueAction,
  deleteIssueAction,
  publishIssueAction,
  rejectIssueAction,
  resolveFlagAction,
  setIssueStatusAction,
  updateIssueContentAction,
} from '../../actions'

export default async function AdminIssuePage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAdmin()
  const { id } = await params
  if (!UUID_RE.test(id)) notFound()
  const db = createAdminClient()

  const { data: issue } = await db
    .from('issues')
    .select(
      '*, category:categories(id, name, slug, government_body), lga:lgas(id, name, state:states(name))',
    )
    .eq('id', id)
    .maybeSingle()
  if (!issue) notFound()

  const [
    { data: evidenceRows },
    { data: updates },
    { data: reporters, count: reporterCount },
    { data: votes },
    audit,
    { agencies, missing },
  ] = await Promise.all([
    // Read through reports, not the public view, so held issues show photos too.
    db.from('reports').select('evidence(url, created_at)').eq('issue_id', id),
    db
      .from('issue_updates')
      .select('id, update_type, message, actor_name, created_at')
      .eq('issue_id', id)
      .order('created_at', { ascending: true }),
    db
      .from('reports')
      .select('id, created_at, user:users(full_name, email)', { count: 'exact' })
      .eq('issue_id', id)
      .order('created_at', { ascending: true })
      .limit(25),
    db
      .from('public_resolution_counts')
      .select('confirmed, denied')
      .eq('issue_id', id)
      .maybeSingle(),
    db
      .from('admin_audit_log')
      .select('id, actor_email, action, details, created_at')
      .eq('target_type', 'issue')
      .eq('target_id', id)
      .order('created_at', { ascending: false })
      .limit(20),
    getAgencies(),
  ])

  const evidence = (evidenceRows ?? []).flatMap(
    (r) => (r.evidence ?? []) as { url: string; created_at: string }[],
  )
  const visibility = moderationStatus(issue)
  const category = one(
    issue.category as {
      name: string
      slug: string
      government_body: string | null
    } | null,
  )
  const lga = one(issue.lga as { name: string; state: unknown } | null)
  const stateName = one(lga?.state as { name: string } | null)?.name
  const ref = issueRef(issue.id)
  const coveringAgencies = agencies.filter(
    (a) =>
      a.is_active &&
      agencyCoversIssue(
        {
          agencyId: a.id,
          isActive: true,
          allAreas: a.covers_all_areas,
          allCategories: a.covers_all_categories,
          lgaIds: new Set(a.lgaIds),
          categoryIds: new Set(a.categoryIds),
        },
        { lga_id: issue.lga_id, category_id: issue.category_id },
      ),
  )
  const assigned = issue.assigned_agency_id
    ? agencies.find((a) => a.id === issue.assigned_agency_id)
    : null

  const DETAILS: [string, React.ReactNode][] = [
    ['Reference', <span key="r" className="mono">{ref}</span>],
    ['Issue id', <span key="i" className="mono break-all text-[12px]">{issue.id}</span>],
    ['Reported', formatDate(issue.created_at)],
    ['Escalated', issue.escalated_at ? formatDate(issue.escalated_at) : '—'],
    ['Resolved', issue.resolved_at ? formatDate(issue.resolved_at) : '—'],
    ['Verified', issue.verified_at ? formatDate(issue.verified_at) : '—'],
    [
      'Coordinates',
      issue.lat != null && issue.lng != null
        ? (
            <a
              key="c"
              href={`https://www.openstreetmap.org/?mlat=${Number(issue.lat)}&mlon=${Number(issue.lng)}#map=15/${Number(issue.lat)}/${Number(issue.lng)}`}
              target="_blank"
              rel="noopener noreferrer"
              className="prose-link mono text-[12.5px]"
            >
              {Number(issue.lat).toFixed(4)}, {Number(issue.lng).toFixed(4)}
            </a>
          )
        : '—',
    ],
  ]

  return (
    <>
      <nav aria-label="Breadcrumb" className="breadcrumb">
        <Link href="/admin/issues">Issues</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="mono">
          {ref}
        </span>
      </nav>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <StatusBadge status={issue.status} />
        {visibility !== 'published' && (
          <span className="tag" style={{ color: 'var(--st-high-fg)', borderColor: 'currentColor' }}>
            {visibility === 'held' ? 'Hidden: held for review' : 'Hidden: rejected'}
          </span>
        )}
        {issue.flagged_reason && (
          <span className="tag" style={{ color: 'var(--error)', borderColor: 'currentColor' }}>
            Flagged
          </span>
        )}
        <span className="flex items-center gap-1.5 text-[14px] text-ink-2">
          <CategoryIcon category={category} size={15} />
          {category?.name ?? 'Other'}
        </span>
      </div>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="max-w-3xl text-[clamp(24px,2.6vw,30px)]">{issue.title}</h1>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14.5px] text-ink-2">
            <span className="flex items-center gap-1.5">
              <MapPin size={15} className="text-ink-3" aria-hidden="true" />
              {[issue.community, lga?.name, stateName].filter(Boolean).join(', ') || 'Location not set'}
            </span>
            <span>Reported {timeAgo(issue.created_at)}</span>
          </p>
        </div>
        {visibility === 'published' && (
          <Link href={`/issues/${issue.id}`} className="button button-secondary button-sm" target="_blank">
            Public page <ExternalLink size={14} aria-hidden="true" />
          </Link>
        )}
      </div>

      {missing && <div className="mt-6"><MigrationNotice /></div>}

      {visibility !== 'published' && (
        <section
          className={`callout mt-6 ${visibility === 'held' ? 'callout-warning' : 'callout-neutral'}`}
          aria-labelledby="review-heading"
        >
          <h2 id="review-heading" className="flex items-center gap-2 text-[16px] font-semibold text-ink">
            <EyeOff size={16} aria-hidden="true" />
            {visibility === 'held'
              ? 'Held for review: not public yet'
              : 'Rejected: only the reporter can see this'}
          </h2>
          {issue.moderation_note && (
            <p className="mt-1.5 text-[14.5px] text-ink-2">
              <span className="font-semibold text-ink">
                {visibility === 'held' ? 'Why it was held:' : 'Reason given:'}
              </span>{' '}
              {issue.moderation_note}
            </p>
          )}
          <p className="mt-1.5 text-[14px] text-ink-2">
            The account that filed it is registered in{' '}
            <span className="font-semibold text-ink">
              {[lga?.name, stateName].filter(Boolean).join(', ') || 'an unknown area'}
            </span>
            . Check the community, address, photos and map pin below against
            that area. Nobody else can see, back or respond to it until it is
            published.
          </p>
          <ReviewForms
            publishAction={publishIssueAction.bind(null, issue.id)}
            rejectAction={rejectIssueAction.bind(null, issue.id)}
            status={visibility}
            suggestedReason={issue.moderation_note ?? null}
          />
        </section>
      )}

      {issue.flagged_reason && (
        <div className="callout callout-error mt-6">
          <p className="flex items-center gap-2 font-semibold text-ink">
            <Flag size={16} aria-hidden="true" /> Flagged for review
          </p>
          <p className="mt-1 text-[14.5px] text-ink-2">{issue.flagged_reason}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <form action={resolveFlagAction.bind(null, issue.id, 'genuine')}>
              <button className="button button-secondary button-sm">
                <CheckCircle size={14} aria-hidden="true" /> Support is genuine: keep high priority
              </button>
            </form>
            <form action={resolveFlagAction.bind(null, issue.id, 'reject')}>
              <button className="button button-danger button-sm">
                <XCircle size={14} aria-hidden="true" /> Reject escalation
              </button>
            </form>
          </div>
        </div>
      )}

      <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          <section className="panel" aria-labelledby="report-heading">
            <div className="panel-header">
              <h2 id="report-heading">What residents reported</h2>
            </div>
            <div className="panel-body">
              <p className="whitespace-pre-wrap leading-relaxed text-ink">{issue.description}</p>
              {issue.address && (
                <p className="mt-4 border-t border-line pt-4 text-[14px] text-ink-2">
                  <span className="font-semibold text-ink">Address or landmark:</span> {issue.address}
                </p>
              )}
              {!!evidence.length && (
                <div className="mt-5 grid grid-cols-3 gap-3 sm:grid-cols-4">
                  {evidence.map((e, i) => (
                    <a key={e.url} href={e.url} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-[4px] border border-line">
                      <Image unoptimized width={240} height={240} src={e.url} alt={`Evidence photo ${i + 1} for ${ref}`} className="aspect-square w-full object-cover" />
                    </a>
                  ))}
                </div>
              )}
            </div>
          </section>

          <details className="panel group">
            <summary className="panel-header cursor-pointer list-none">
              <h2>Edit issue text</h2>
              <span className="text-[13px] text-ink-3 group-open:hidden">
                Fix typos or remove personal details
              </span>
            </summary>
            <div className="panel-body">
              <ContentForm
                action={updateIssueContentAction.bind(null, issue.id)}
                initial={{
                  title: issue.title,
                  description: issue.description,
                  community: issue.community,
                  address: issue.address,
                }}
              />
            </div>
          </details>

          <section className="panel" aria-labelledby="timeline-heading">
            <div className="panel-header">
              <h2 id="timeline-heading">Agency responses</h2>
              <span className="text-[12.5px] text-ink-3">Public · oldest first</span>
            </div>
            {!updates?.length ? (
              <p className="panel-body text-[14px] text-ink-2">No agency has responded yet.</p>
            ) : (
              <ol className="panel-body space-y-4">
                {updates.map((u) => (
                  <li key={u.id} className="flex gap-3">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-[var(--st-review-dot)]" aria-hidden="true" />
                    <div>
                      <p className="text-[14.5px] font-semibold capitalize text-ink">{u.update_type.replace('_', ' ')}</p>
                      <p className="mt-0.5 text-[14px] text-ink-2">{u.message}</p>
                      <p className="mono mt-1 text-[12px] text-ink-3">
                        {u.actor_name ?? 'Public authority'} · {formatDate(u.created_at)}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>

          <section className="panel overflow-hidden" aria-labelledby="reporters-heading">
            <div className="panel-header">
              <h2 id="reporters-heading">Reporters</h2>
              <span className="text-[12.5px] text-ink-3">Private · admins only</span>
            </div>
            {!reporters?.length ? (
              <p className="panel-body text-[14px] text-ink-2">No reports recorded.</p>
            ) : (
              <>
                <ul className="divide-y divide-line">
                  {reporters.map((r) => {
                    const user = one(r.user as unknown as { full_name: string; email: string | null } | null)
                    return (
                      <li key={r.id} className="flex items-center gap-3 px-5 py-2.5 text-[14px]">
                        <span className="min-w-0 flex-1 truncate">
                          <span className="font-medium text-ink">{user?.full_name ?? 'Deleted account'}</span>
                          {user?.email && <span className="text-ink-3"> · {user.email}</span>}
                        </span>
                        <span className="mono shrink-0 text-[12px] text-ink-3">{formatDate(r.created_at)}</span>
                      </li>
                    )
                  })}
                </ul>
                {(reporterCount ?? 0) > reporters.length && (
                  <p className="panel-footer text-[13px] text-ink-3">
                    Showing the first {reporters.length} of {reporterCount}.
                  </p>
                )}
              </>
            )}
          </section>

          <section className="panel overflow-hidden" aria-labelledby="history-heading">
            <div className="panel-header">
              <h2 id="history-heading">Admin history</h2>
            </div>
            {isMissingSchema(audit.error) ? (
              <p className="panel-body text-[14px] text-ink-2">Available after the database update.</p>
            ) : !audit.data?.length ? (
              <p className="panel-body text-[14px] text-ink-2">No admin changes to this issue.</p>
            ) : (
              <ul className="divide-y divide-line">
                {audit.data.map((a) => {
                  const d = a.details as { from?: string; to?: string; note?: string | null }
                  return (
                    <li key={a.id} className="px-5 py-3 text-[14px]">
                      <p className="font-medium text-ink">
                        {auditLabel(a.action)}
                        {d.from && d.to && (
                          <span className="font-normal text-ink-2"> · {d.from.replace('_', ' ')} → {d.to.replace('_', ' ')}</span>
                        )}
                      </p>
                      {d.note && <p className="mt-0.5 text-ink-2">“{d.note}”</p>}
                      <p className="mono mt-0.5 text-[12px] text-ink-3">{a.actor_email} · {formatDate(a.created_at)}</p>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>

          {visibility === 'published' && (
            <details className="panel group">
              <summary className="panel-header cursor-pointer list-none">
                <h2>Hide from the public</h2>
                <span className="text-[13px] text-ink-3 group-open:hidden">
                  For reports filed outside the reporter’s area
                </span>
              </summary>
              <div className="panel-body">
                <p className="mb-4 max-w-2xl text-[14.5px] text-ink-2">
                  Removes the issue from public pages, agencies and the
                  government API, and stops anyone backing it. The reporter
                  keeps access and sees your reason. You can publish it again
                  later. Needs migration 014.
                </p>
                <HideIssueForm action={rejectIssueAction.bind(null, issue.id)} />
              </div>
            </details>
          )}

          <section className="panel border-[var(--error)]" aria-labelledby="danger-heading">
            <div className="panel-header">
              <h2 id="danger-heading" className="text-error">Delete this issue</h2>
            </div>
            <div className="panel-body">
              <p className="mb-4 max-w-2xl text-[14.5px] text-ink-2">
                Removes the issue, every report and vote on it, and its public
                timeline. This cannot be undone. Use it for spam, abuse or
                reports that expose private information.
              </p>
              <DeleteIssueForm action={deleteIssueAction.bind(null, issue.id)} reference={ref} />
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="panel" aria-labelledby="support-heading">
            <div className="panel-body">
              <h2 id="support-heading" className="eyebrow">Community support</h2>
              <p className="mt-2 flex items-baseline gap-2">
                <span className="text-[30px] font-semibold leading-none tabular">{issue.report_count}</span>
                <span className="text-ink-2">of {issue.threshold} residents</span>
              </p>
              <SupportMeter count={issue.report_count} threshold={issue.threshold} size="lg" showCount={false} className="mt-3" />
              {votes && (
                <p className="mt-3 text-[14px] text-ink-2">
                  Fix votes: <span className="font-semibold text-ink">{votes.confirmed}</span> confirmed,{' '}
                  <span className="font-semibold text-ink">{votes.denied}</span> still a problem
                </p>
              )}
            </div>
          </section>

          <section className="panel" aria-labelledby="status-heading">
            <div className="panel-header">
              <h2 id="status-heading">Status</h2>
            </div>
            <div className="panel-body">
              <StatusForm action={setIssueStatusAction.bind(null, issue.id)} current={issue.status} />
            </div>
          </section>

          <section className="panel" aria-labelledby="agency-heading">
            <div className="panel-header">
              <h2 id="agency-heading">Agencies</h2>
            </div>
            <div className="panel-body space-y-4">
              <div>
                <p className="field-label">Can see it through their coverage</p>
                {missing ? (
                  <p className="mt-1 text-[14px] text-ink-2">Available after the database update.</p>
                ) : coveringAgencies.length ? (
                  <ul className="mt-1.5 space-y-1">
                    {coveringAgencies.map((a) => (
                      <li key={a.id}>
                        <Link href={`/admin/agencies/${a.id}`} className="prose-link text-[14.5px]">{a.name}</Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-1 text-[14px] font-medium text-[var(--st-high-fg)]">
                    No active agency covers this LGA and category.
                  </p>
                )}
              </div>
              {category?.government_body && (
                <p className="text-[13.5px] text-ink-2">
                  Usually responsible: {category.government_body}
                </p>
              )}
              {!missing && (
                <div className="border-t border-line pt-4">
                  {assigned && (
                    <p className="mb-3 text-[14px] text-ink-2">
                      Assigned to <span className="font-semibold text-ink">{assigned.name}</span>
                    </p>
                  )}
                  <AssignForm
                    action={assignIssueAction.bind(null, issue.id)}
                    agencies={agencies.map((a) => ({ id: a.id, name: a.name, is_active: a.is_active }))}
                    current={issue.assigned_agency_id ?? null}
                  />
                </div>
              )}
            </div>
          </section>

          <section className="panel" aria-labelledby="details-heading">
            <div className="panel-header">
              <h2 id="details-heading">Record details</h2>
            </div>
            <dl className="panel-body space-y-2.5 text-[14px]">
              {DETAILS.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 border-b border-line pb-2.5 last:border-0 last:pb-0">
                  <dt className="text-ink-2">{label}</dt>
                  <dd className="text-right font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </section>
        </aside>
      </div>
    </>
  )
}
