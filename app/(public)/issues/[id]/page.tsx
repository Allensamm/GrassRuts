import Image from 'next/image'
import { one } from '@/lib/relations'
import { notFound } from 'next/navigation'
import {
  BadgeCheck,
  CalendarDays,
  CircleCheck,
  EyeOff,
  FileText,
  Landmark,
  MapPin,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react'
import Link from '@/components/ui/Link'
import { createClient } from '@/lib/supabase/server'
import { moderationStatus } from '@/lib/review'
import { cn, formatDate, isRecent, issueRef, timeAgo } from '@/lib/utils'
import { StatusBadge } from '@/components/ui/Badge'
import CategoryIcon from '@/components/ui/CategoryIcon'
import { LIFECYCLE } from '@/lib/categories'
import RealtimeReportCount from '@/components/issues/RealtimeReportCount'
import AddReportButton from '@/components/issues/AddReportButton'
import ResolutionVote from '@/components/issues/ResolutionVote'
import WatchlistButton from '@/components/issues/WatchlistButton'
import ShareButton from '@/components/issues/ShareButton'

interface Props {
  params: Promise<{ id: string }>
}

export default async function IssueDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  // Independent lookups run together: one wait for the database, not five.
  const [
    {
      data: { user },
    },
    { data: issue },
    { data: voteCounts, error: voteError },
    { data: evidence, error: evidenceError },
    { data: govUpdates, error: updatesError },
  ] = await Promise.all([
    supabase.auth.getUser(),
    supabase
      .from('issues')
      // '*' includes moderation_status once migration 014 is applied. Row
      // security only returns an unpublished issue to the resident who filed it.
      .select(
        `
      *,
      category:categories(slug, name, icon, government_body),
      lga:lgas(id, name, state:states(name))
    `,
      )
      .eq('id', id)
      .single(),
    supabase
      .from('public_resolution_counts')
      .select('confirmed,denied')
      .eq('issue_id', id)
      .maybeSingle(),
    supabase
      .from('public_issue_evidence')
      .select('url')
      .eq('issue_id', id)
      .limit(9),
    supabase
      .from('issue_updates')
      .select('update_type, message, created_at, actor_name')
      .eq('issue_id', id)
      .order('created_at', { ascending: true }),
  ])

  if (!issue) notFound()

  const visibility = moderationStatus(issue)
  const hidden = visibility !== 'published'
  const category = one(issue.category)
  const lga = one(issue.lga)
  const lgaState = Array.isArray(lga?.state) ? lga.state[0] : lga?.state

  // Check if user has reported, their resolution vote, diaspora status, and watchlist
  let userHasReported = false
  let userVote: boolean | null = null
  let isDisaspora = false
  let isWatching = false
  if (user) {
    const [
      { data: report },
      { data: confirmation },
      { data: profile },
      { data: watchEntry },
    ] = await Promise.all([
      supabase
        .from('reports')
        .select('id')
        .eq('issue_id', id)
        .eq('user_id', user.id)
        .single(),
      supabase
        .from('resolution_confirmations')
        .select('is_resolved')
        .eq('issue_id', id)
        .eq('user_id', user.id)
        .single(),
      supabase.from('users').select('is_diaspora').eq('id', user.id).single(),
      supabase
        .from('watchlist')
        .select('id')
        .eq('user_id', user.id)
        .eq('lga_id', issue.lga_id ?? 0)
        .maybeSingle(),
    ])
    userHasReported = !!report
    userVote = confirmation?.is_resolved ?? null
    isDisaspora = profile?.is_diaspora ?? false
    isWatching = !!watchEntry
  }

  const confirmedCount = voteCounts?.confirmed ?? 0,
    deniedCount = voteCounts?.denied ?? 0

  // Build timeline
  type TimelineKind = 'reported' | 'escalated' | 'agency' | 'resolved' | 'verified'
  type TimelineEvent = {
    date: string
    label: string
    sublabel?: string
    kind: TimelineKind
  }
  const timeline: TimelineEvent[] = []
  timeline.push({
    date: issue.created_at,
    label: 'Issue reported',
    sublabel: hidden
      ? 'Filed by you. Not public: a moderator is checking it.'
      : 'Filed by a resident of this LGA and published after moderation.',
    kind: 'reported',
  })
  if (issue.escalated_at) {
    timeline.push({
      date: issue.escalated_at,
      label: 'Flagged high priority',
      sublabel: `${issue.threshold} residents backed this issue.`,
      kind: 'escalated',
    })
  }
  for (const u of govUpdates ?? []) {
    const typeLabel: Record<string, string> = {
      acknowledged: 'Agency acknowledged the issue',
      in_progress: 'Agency reported work in progress',
      resolved: 'Agency marked the issue resolved',
      rejected: 'Agency declined the issue',
    }
    timeline.push({
      date: u.created_at,
      label: typeLabel[u.update_type] ?? u.update_type,
      sublabel: [u.actor_name || 'Public authority', u.message]
        .filter(Boolean)
        .join(' — '),
      kind: 'agency',
    })
  }
  if (issue.resolved_at) {
    timeline.push({
      date: issue.resolved_at,
      label: 'Marked resolved — awaiting residents',
      sublabel: 'Reporters have been asked to confirm whether it is fixed.',
      kind: 'resolved',
    })
  }
  if (issue.verified_at) {
    timeline.push({
      date: issue.verified_at,
      label: 'Fix verified by the community',
      sublabel: 'At least half of reporters confirmed the issue is resolved.',
      kind: 'verified',
    })
  }
  timeline.sort(
    (a, b) => new Date(a.date).getTime() - new Date(b.date).getTime(),
  )

  const TIMELINE_STYLE: Record<
    TimelineKind,
    { Icon: LucideIcon; color: string; bg: string }
  > = {
    reported: {
      Icon: FileText,
      color: 'var(--st-pending-fg)',
      bg: 'var(--st-pending-bg)',
    },
    escalated: {
      Icon: TrendingUp,
      color: 'var(--st-high-fg)',
      bg: 'var(--st-high-bg)',
    },
    agency: {
      Icon: Landmark,
      color: 'var(--st-review-fg)',
      bg: 'var(--st-review-bg)',
    },
    resolved: {
      Icon: CircleCheck,
      color: 'var(--st-resolved-fg)',
      bg: 'var(--st-resolved-bg)',
    },
    verified: {
      Icon: BadgeCheck,
      color: 'var(--st-verified-fg)',
      bg: 'var(--st-verified-bg)',
    },
  }

  const stageIndex = Math.max(
    0,
    LIFECYCLE.findIndex((s) => s.status === issue.status),
  )
  const firstAgencyUpdate = (govUpdates ?? [])[0]?.created_at
  const stageDates: (string | null | undefined)[] = [
    issue.created_at,
    issue.escalated_at,
    firstAgencyUpdate,
    issue.resolved_at,
    issue.verified_at,
  ]
  const placeLine = [issue.community, lga?.name, lgaState?.name]
    .filter(Boolean)
    .join(', ')
  const ref = issueRef(issue.id)

  const isResolved = issue.status === 'resolved' || issue.status === 'verified'

  return (
    <>
      <div className="page-header">
        <div className="site-container pt-7 pb-8">
          <nav aria-label="Breadcrumb" className="breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <Link href="/explore">Public reports</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page" className="mono">
              {ref}
            </span>
          </nav>

          <div className="mt-6 flex flex-wrap items-center gap-x-3 gap-y-2">
            <StatusBadge status={issue.status} />
            <span className="flex items-center gap-1.5 text-[14px] text-ink-2">
              <CategoryIcon category={category} size={15} />
              {category?.name ?? 'Other'}
            </span>
          </div>
          <h1 className="mt-3 max-w-4xl text-[clamp(26px,3.2vw,38px)] leading-tight">
            {issue.title}
          </h1>
          <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[14.5px] text-ink-2">
            {placeLine && (
              <span className="flex items-center gap-1.5">
                <MapPin size={15} className="text-ink-3" aria-hidden="true" />
                {placeLine}
              </span>
            )}
            <span className="flex items-center gap-1.5">
              <CalendarDays
                size={15}
                className="text-ink-3"
                aria-hidden="true"
              />
              Reported {formatDate(issue.created_at)}
            </span>
          </div>

          <div className="panel mt-8 px-5 pt-5 pb-4 sm:px-6">
            <h2 className="sr-only">Progress</h2>
            <ol className="lifecycle">
              {LIFECYCLE.map((stage, i) => {
                const state =
                  i < stageIndex ? 'done' : i === stageIndex ? 'current' : 'todo'
                return (
                  <li
                    key={stage.status}
                    className="lifecycle-step pr-3"
                    data-state={state}
                    aria-current={state === 'current' ? 'step' : undefined}
                  >
                    <span className="lifecycle-dot" aria-hidden="true" />
                    <p
                      className={cn(
                        'text-[14px] font-semibold',
                        state === 'todo' ? 'text-ink-3' : 'text-ink',
                      )}
                    >
                      {stage.label}
                    </p>
                    <p className="mono mt-0.5 text-[12px] text-ink-3">
                      {state === 'todo'
                        ? 'Not yet'
                        : stageDates[i]
                          ? formatDate(stageDates[i]!)
                          : state === 'current'
                            ? 'Current stage'
                            : 'Completed'}
                    </p>
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
      </div>

      <div className="site-container grid gap-8 py-8 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {hidden && (
            <section
              className={cn(
                'callout',
                visibility === 'held' ? 'callout-warning' : 'callout-neutral',
              )}
              aria-labelledby="review-heading"
            >
              <h2
                id="review-heading"
                className="flex items-center gap-2 text-[16px] font-semibold text-ink"
              >
                <EyeOff size={16} aria-hidden="true" />
                {visibility === 'held'
                  ? 'Waiting for a moderator: only you can see this'
                  : 'Not published: only you can see this'}
              </h2>
              {issue.moderation_note && (
                <p className="mt-1.5 text-[14.5px]">{issue.moderation_note}</p>
              )}
              <p className="mt-1.5 text-[14.5px]">
                {visibility === 'held'
                  ? 'Residents can only report issues in the local government area on their account. A moderator will publish this or explain why not, and you’ll get a notification either way.'
                  : 'If the issue is in your local government area, you can file a new report with a clearer community, address or map pin.'}
              </p>
            </section>
          )}
          {(voteError || evidenceError || updatesError) && (
            <p role="status" className="callout callout-warning">
              Some photos, activity, or verification totals are temporarily
              unavailable. Please try again later.
            </p>
          )}

          {/* Resolution vote (when an agency marks resolved) */}
          {issue.status === 'resolved' && userHasReported && !voteError && (
            <ResolutionVote
              issueId={id}
              userVote={userVote}
              confirmedCount={confirmedCount ?? 0}
              deniedCount={deniedCount ?? 0}
              totalReporters={issue.report_count}
            />
          )}

          <section className="panel" aria-labelledby="desc-heading">
            <div className="panel-header">
              <h2 id="desc-heading">What residents reported</h2>
            </div>
            <div className="panel-body">
              <p className="whitespace-pre-wrap leading-relaxed text-ink">
                {issue.description}
              </p>
              {issue.address && (
                <p className="mt-4 flex items-start gap-2 border-t border-line pt-4 text-[14px] text-ink-2">
                  <MapPin
                    size={15}
                    className="mt-0.5 shrink-0 text-ink-3"
                    aria-hidden="true"
                  />
                  <span>
                    <span className="font-semibold text-ink">
                      Address or landmark:
                    </span>{' '}
                    {issue.address}
                  </span>
                </p>
              )}
            </div>
          </section>

          {evidence && evidence.length > 0 && (
            <section className="panel" aria-labelledby="evidence-heading">
              <div className="panel-header">
                <h2 id="evidence-heading">Photo evidence</h2>
                <span className="mono text-[12.5px] text-ink-3">
                  {evidence.length} photo{evidence.length === 1 ? '' : 's'}
                </span>
              </div>
              <div className="panel-body grid grid-cols-2 gap-3 sm:grid-cols-3">
                {evidence.map((e, i) => (
                  <a
                    key={i}
                    href={e.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block overflow-hidden rounded-[4px] border border-line"
                  >
                    <Image
                      unoptimized
                      width={400}
                      height={400}
                      src={e.url}
                      alt={`Evidence photo ${i + 1} for ${ref}`}
                      className="aspect-square w-full object-cover"
                    />
                  </a>
                ))}
              </div>
            </section>
          )}

          <section className="panel" aria-labelledby="timeline-heading">
            <div className="panel-header">
              <h2 id="timeline-heading">Public timeline</h2>
              <span className="text-[12.5px] text-ink-3">Oldest first</span>
            </div>
            <ol className="panel-body">
              {timeline.map((event, i) => {
                const { Icon, color, bg } = TIMELINE_STYLE[event.kind]
                return (
                  <li key={i} className="flex gap-4">
                    <div className="flex flex-col items-center">
                      <span
                        className="grid h-8 w-8 shrink-0 place-items-center rounded-full"
                        style={{ color, background: bg }}
                        aria-hidden="true"
                      >
                        <Icon size={16} strokeWidth={1.75} />
                      </span>
                      {i < timeline.length - 1 && (
                        <span className="my-1 w-px flex-1 bg-line" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 pb-6">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                        <p className="font-semibold text-ink">{event.label}</p>
                        <time
                          dateTime={event.date}
                          title={new Date(event.date).toLocaleString('en-NG')}
                          className="mono text-[12.5px] text-ink-3"
                        >
                          {formatDate(event.date)}
                          {isRecent(event.date) && ` · ${timeAgo(event.date)}`}
                        </time>
                      </div>
                      {event.sublabel && (
                        <p className="mt-1 text-[14.5px] leading-relaxed text-ink-2">
                          {event.sublabel}
                        </p>
                      )}
                    </div>
                  </li>
                )
              })}
            </ol>
          </section>

          <p className="text-[13.5px] text-ink-3">
            {hidden
              ? 'This report is visible only to you until a moderator publishes it.'
              : 'Issues are public. Account details of reporters are not shown.'}{' '}
            Please keep personal information out of reports and photos.
          </p>
        </div>

        <aside className="space-y-4" aria-label="Issue actions and details">
          {!hidden && (
            <RealtimeReportCount
              issueId={id}
              initialCount={issue.report_count}
              threshold={issue.threshold}
              initialStatus={issue.status}
            >
              <AddReportButton
                signedIn={!!user}
                issueId={id}
                userHasReported={userHasReported}
                isResolved={isResolved}
                isDisaspora={isDisaspora}
              />
            </RealtimeReportCount>
          )}

          <section className="panel" aria-labelledby="authority-heading">
            <div className="panel-body">
              <h2
                id="authority-heading"
                className="eyebrow"
              >
                Responsible authority
              </h2>
              <p className="mt-2 flex items-start gap-2 font-semibold text-ink">
                <Landmark
                  size={17}
                  className="mt-0.5 shrink-0 text-ink-3"
                  aria-hidden="true"
                />
                {category?.government_body || 'Relevant local authority'}
              </p>
              <p className="mt-2 text-[13.5px] leading-relaxed text-ink-3">
                Shown to identify who is usually responsible. It does not mean
                the authority has seen or acknowledged this issue.
              </p>
            </div>
          </section>

          {!hidden && (
            <section className="panel" aria-labelledby="follow-heading">
              <div className="panel-body">
                <h2 id="follow-heading" className="eyebrow">
                  Follow this issue
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  <ShareButton
                    title={issue.title}
                    reportCount={issue.report_count}
                    lgaName={lga?.name ?? 'your area'}
                  />
                  {lga && user && (
                    <WatchlistButton
                      lgaId={lga.id}
                      lgaName={lga.name}
                      initialWatching={isWatching}
                    />
                  )}
                </div>
              </div>
            </section>
          )}

          <section className="panel" aria-labelledby="record-heading">
            <div className="panel-body">
              <h2 id="record-heading" className="eyebrow">
                Record details
              </h2>
              <dl className="mt-3 divide-y divide-line text-[14px]">
                {[
                  ['Reference', <span key="r" className="mono">{ref}</span>],
                  ['Category', category?.name ?? 'Other'],
                  ['LGA', lga?.name ?? '—'],
                  ['State', lgaState?.name ?? '—'],
                  ['Reported', formatDate(issue.created_at)],
                  ['Threshold', `${issue.threshold} residents`],
                ].map(([k, v]) => (
                  <div
                    key={k as string}
                    className="flex justify-between gap-4 py-2"
                  >
                    <dt className="text-ink-3">{k}</dt>
                    <dd className="text-right font-medium text-ink">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
        </aside>
      </div>
    </>
  )
}
