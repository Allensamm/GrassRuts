import { one } from '@/lib/relations'
import { redirect } from 'next/navigation'
import Link from '@/components/ui/Link'
import { createClient } from '@/lib/supabase/server'
import { timeAgo } from '@/lib/utils'
import PageIntro from '@/components/ui/PageIntro'
import SupportMeter from '@/components/ui/SupportMeter'
import {
  Bell,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react'

export default async function NotificationsPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const [{ data: notifications }, { data: profile }] = await Promise.all([
    supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50),
    supabase
      .from('users')
      .select('lga_id, lga:lgas(name)')
      .eq('id', user.id)
      .single(),
  ])

  const unreadIds = (notifications ?? [])
    .filter((n) => !n.is_read)
    .map((n) => n.id)

  // Mark all as read
  if (unreadIds.length > 0) {
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .in('id', unreadIds)
  }

  // LGA stats for right panel
  const lga = one(profile?.lga)
  const lgaStats = {
    total: 0,
    pending: 0,
    high_priority: 0,
    resolved: 0,
    in_review: 0,
  }
  let highPriorityIssues: {
    id: string
    title: string
    report_count: number
    threshold: number
  }[] = []

  if (profile?.lga_id) {
    const [{ data: statRows }, { data: hotIssues }] = await Promise.all([
      supabase.from('issues').select('status').eq('lga_id', profile.lga_id),
      supabase
        .from('issues')
        .select('id, title, report_count, threshold')
        .eq('lga_id', profile.lga_id)
        .eq('status', 'high_priority')
        .order('report_count', { ascending: false })
        .limit(3),
    ])

    for (const row of statRows ?? []) {
      lgaStats.total++
      if (row.status === 'pending') lgaStats.pending++
      else if (row.status === 'high_priority') lgaStats.high_priority++
      else if (row.status === 'resolved') lgaStats.resolved++
      else if (row.status === 'in_review') lgaStats.in_review++
    }
    highPriorityIssues = hotIssues ?? []
  }

  return (
    <div className="app-content">
      <PageIntro
        eyebrow="Updates"
        title="Updates on issues you follow"
        description={
          unreadIds.length > 0
            ? `${unreadIds.length} new since your last visit. Opening this page marks them as read.`
            : 'Escalations, agency responses and verification requests for issues you’ve reported.'
        }
      />
      <div className="flex items-start gap-6">
        <section className="min-w-0 flex-1" aria-label="Notifications">
          {!notifications || notifications.length === 0 ? (
            <div className="empty-state">
              <Bell size={28} className="mx-auto text-ink-3" aria-hidden="true" />
              <p className="mt-3 font-semibold text-ink">No updates yet</p>
              <p className="mt-1 text-sm">
                We’ll let you know when an issue you reported is escalated,
                answered or marked resolved.
              </p>
            </div>
          ) : (
            <ul className="panel divide-y divide-line overflow-hidden">
              {notifications.map((n) => {
                const isNew = unreadIds.includes(n.id)
                return (
                  <li key={n.id}>
                    <Link
                      href={n.issue_id ? `/issues/${n.issue_id}` : '/notifications'}
                      className={`flex items-start gap-3 px-5 py-4 transition-colors hover:bg-canvas ${
                        isNew ? 'bg-brand-tint/50' : ''
                      }`}
                    >
                      <span
                        className={`mt-2 h-2 w-2 shrink-0 rounded-full ${
                          isNew ? 'bg-brand' : 'bg-transparent'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-baseline justify-between gap-x-4">
                          <p className="font-semibold text-ink">
                            {n.title}
                            {isNew && <span className="sr-only"> (new)</span>}
                          </p>
                          <time
                            dateTime={n.created_at}
                            className="mono text-[12.5px] text-ink-3"
                          >
                            {timeAgo(n.created_at)}
                          </time>
                        </div>
                        <p className="mt-0.5 text-[14.5px] leading-relaxed text-ink-2">
                          {n.message}
                        </p>
                      </div>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <aside className="sticky top-24 hidden w-80 shrink-0 space-y-4 lg:block">
          {lga && (
            <section className="panel" aria-labelledby="lga-overview">
              <div className="panel-header">
                <h2 id="lga-overview">{lga.name} at a glance</h2>
              </div>
              <dl className="grid grid-cols-2 gap-px bg-line">
                {[
                  { label: 'On record', value: lgaStats.total, dot: 'var(--ink)' },
                  { label: 'High priority', value: lgaStats.high_priority, dot: 'var(--st-high-dot)' },
                  { label: 'Reported', value: lgaStats.pending, dot: 'var(--st-pending-dot)' },
                  { label: 'Resolved', value: lgaStats.resolved, dot: 'var(--st-resolved-dot)' },
                ].map((k) => (
                  <div key={k.label} className="bg-white px-4 py-3">
                    <dt className="flex items-center gap-1.5 text-[12.5px] text-ink-2">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ background: k.dot }}
                        aria-hidden="true"
                      />
                      {k.label}
                    </dt>
                    <dd className="mt-1 text-[22px] font-semibold tabular text-ink">
                      {k.value}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          )}

          {highPriorityIssues.length > 0 && (
            <section className="panel" aria-labelledby="urgent-heading">
              <div className="panel-header">
                <h2 id="urgent-heading" className="flex items-center gap-2">
                  <TrendingUp
                    size={15}
                    className="text-[var(--st-high-dot)]"
                    aria-hidden="true"
                  />
                  High priority in your LGA
                </h2>
              </div>
              <ul className="divide-y divide-line">
                {highPriorityIssues.map((issue) => (
                  <li key={issue.id}>
                    <Link
                      href={`/issues/${issue.id}`}
                      className="block px-5 py-3 hover:bg-canvas"
                    >
                      <p className="line-clamp-2 text-[14px] font-medium leading-snug text-ink">
                        {issue.title}
                      </p>
                      <SupportMeter
                        count={issue.report_count}
                        threshold={issue.threshold}
                        className="mt-2"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="panel" aria-labelledby="types-heading">
            <div className="panel-header">
              <h2 id="types-heading">What you’ll be told about</h2>
            </div>
            <ul className="panel-body space-y-3">
              {[
                {
                  icon: TrendingUp,
                  color: 'var(--st-high-dot)',
                  label: 'Escalation',
                  desc: 'An issue reached the community threshold',
                },
                {
                  icon: AlertCircle,
                  color: 'var(--st-review-dot)',
                  label: 'Agency response',
                  desc: 'An official acknowledged or updated it',
                },
                {
                  icon: CheckCircle2,
                  color: 'var(--st-resolved-dot)',
                  label: 'Verification request',
                  desc: 'An agency says it is fixed — confirm or reject',
                },
                {
                  icon: Clock,
                  color: 'var(--ink-3)',
                  label: 'Activity',
                  desc: 'Other changes on issues you reported',
                },
              ].map(({ icon: Icon, color, label, desc }) => (
                <li key={label} className="flex items-start gap-2.5">
                  <Icon
                    size={15}
                    className="mt-0.5 shrink-0"
                    style={{ color }}
                    aria-hidden="true"
                  />
                  <div>
                    <p className="text-[14px] font-semibold text-ink">{label}</p>
                    <p className="text-[13px] text-ink-2">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
