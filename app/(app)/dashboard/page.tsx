import { one, pageNumber } from '@/lib/relations'
import { redirect } from 'next/navigation'
import Link from '@/components/ui/Link'
import { ArrowRight, Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import PageIntro from '@/components/ui/PageIntro'
import IssueTable from '@/components/issues/IssueTable'
import { isPublished } from '@/lib/review'
import FilterSidebar from '@/components/dashboard/FilterSidebar'
import type { IssueStatus } from '@/types'

interface Props {
  searchParams: Promise<{
    status?: string
    category?: string
    q?: string
    sort?: string
    page?: string
  }>
}

const VALID_STATUSES: IssueStatus[] = [
  'pending',
  'high_priority',
  'in_review',
  'resolved',
  'verified',
]

export default async function DashboardPage({ searchParams }: Props) {
  const {
    status: statusParam,
    category: categoryParam,
    q,
    sort,
    page,
  } = await searchParams
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profileRaw } = await supabase
    .from('users')
    .select(
      'id, full_name, lga_id, is_diaspora, lga:lgas(id, name, state:states(name))',
    )
    .eq('id', user.id)
    .single()

  if (!profileRaw) redirect('/signup/profile')

  const rawLga = one(profileRaw.lga)
  const profile = {
    ...profileRaw,
    lga: rawLga ? { ...rawLga, state: one(rawLga.state) } : null,
  }

  // Parse multi-value filter params
  const activeStatuses = (statusParam ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter((s) => VALID_STATUSES.includes(s as IssueStatus)) as IssueStatus[]

  const activeCategories = (categoryParam ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

  // Fetch watchlist for diaspora users
  let watchlistLgaIds: number[] = []
  let areaLabel = profile.lga?.name ?? 'your area'

  if (profile.is_diaspora) {
    const { data: watchlist } = await supabase
      .from('watchlist')
      .select('lga_id, lga:lgas(id, name)')
      .eq('user_id', user.id)

    watchlistLgaIds = (watchlist ?? []).map((w) => w.lga_id)

    if (watchlistLgaIds.length > 0) {
      const names = (watchlist ?? [])
        .map((w) => {
          const l = one(w.lga)
          return l?.name
        })
        .filter(Boolean)
      areaLabel = names.join(', ')
    }
  }

  // Build issues query
  let query = supabase
    .from('issues')
    .select(
      // '*' includes moderation_status after migration 014; the reporter's
      // own unpublished issues are left out below (they are in My reports).
      `*, category:categories(name, icon, slug), lga:lgas(name)`,
      { count: 'exact' },
    )
    .range((pageNumber(page) - 1) * 20, pageNumber(page) * 20 - 1)

  if (profile.is_diaspora) {
    if (watchlistLgaIds.length > 0) {
      query = query.in('lga_id', watchlistLgaIds)
    } else {
      query = query.eq('lga_id', -1) // no results
    }
  } else if (profile.lga_id) {
    query = query.eq('lga_id', profile.lga_id)
  }

  if (activeStatuses.length > 0) {
    query = query.in('status', activeStatuses)
  }
  if (activeCategories.length > 0) {
    const { data: cats } = await supabase
      .from('categories')
      .select('id')
      .in('slug', activeCategories)
    query = query.in(
      'category_id',
      (cats ?? []).map((c) => c.id),
    )
  }

  if (q?.trim())
    query = query.ilike(
      'title',
      `%${q.trim().slice(0, 100).replace(/[%_]/g, '')}%`,
    )
  query = query
    .order(sort === 'reports' ? 'report_count' : 'created_at', {
      ascending: false,
    })
    .order('id')

  const { data: issues, error: queryError, count: totalMatches } = await query
  const issueList = (issues ?? []).filter(isPublished).map((issue) => ({
    ...issue,
    category: one(issue.category),
    lga: one(issue.lga),
  }))

  const areaQuery = (status?: string) => {
    let query = supabase
      .from('issues')
      .select('id', { count: 'exact', head: true })
    if (profile.is_diaspora) query = query.in('lga_id', watchlistLgaIds)
    else if (profile.lga_id) query = query.eq('lga_id', profile.lga_id)
    if (status) query = query.eq('status', status)
    return query
  }
  const stats = await Promise.all([
    areaQuery(),
    areaQuery('high_priority'),
    areaQuery('in_review'),
    areaQuery('verified'),
  ])
  const currentPage = pageNumber(page)
  const pageHref = (n: number) => {
    const p = new URLSearchParams()
    if (statusParam) p.set('status', statusParam)
    if (categoryParam) p.set('category', categoryParam)
    if (q) p.set('q', q)
    if (sort) p.set('sort', sort)
    p.set('page', String(n))
    return `/dashboard?${p}`
  }
  const total = totalMatches ?? 0
  const placeName = profile.lga
    ? [profile.lga.name, profile.lga.state?.name].filter(Boolean).join(', ')
    : 'your area'
  const KPIS = [
    { label: 'Issues on record', dot: 'var(--ink)', index: 0 },
    { label: 'High priority', dot: 'var(--st-high-dot)', index: 1 },
    { label: 'Under agency review', dot: 'var(--st-review-dot)', index: 2 },
    { label: 'Verified fixed', dot: 'var(--st-verified-dot)', index: 3 },
  ]
  return (
    <div className="app-content">
      <PageIntro
        eyebrow={profile.is_diaspora ? 'Watchlist' : 'Overview'}
        title={
          profile.is_diaspora
            ? 'Communities you watch'
            : `Reports in ${profile.lga?.name ?? 'your area'}`
        }
        description={
          profile.is_diaspora
            ? watchlistLgaIds.length
              ? `Following ${areaLabel}. Share issues to help them reach the right people.`
              : 'You are not watching any communities yet. Open any public report and choose “Watch” to follow its LGA.'
            : `Welcome back, ${profile.full_name.split(' ')[0]}. This is the public record for ${placeName}. Back issues you also live with, and follow their progress.`
        }
        action={
          profile.is_diaspora ? (
            <Link href="/explore" className="button button-secondary">
              Browse public reports
            </Link>
          ) : (
            <Link href="/report" className="button button-primary">
              <Plus size={18} aria-hidden="true" />
              Report an issue
            </Link>
          )
        }
      />
      <dl className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {KPIS.map(({ label, dot, index }) => (
          <div key={label} className="kpi">
            <dt className="kpi-label">
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ background: dot }}
                aria-hidden="true"
              />
              {label}
            </dt>
            <dd className="kpi-value">
              {stats[index].error ? '—' : (stats[index].count ?? 0)}
            </dd>
          </div>
        ))}
      </dl>
      <section className="panel overflow-hidden" aria-labelledby="area-reports">
        <div className="panel-header flex-wrap">
          <div>
            <h2 id="area-reports">
              {profile.is_diaspora ? 'Reports you follow' : 'Reports in your LGA'}
            </h2>
            {q && (
              <p className="mt-0.5 text-[13.5px] text-ink-2">
                Results for “{q.slice(0, 100)}”
              </p>
            )}
          </div>
          <Link href="/explore" className="text-link text-sm">
            All of Nigeria <ArrowRight size={15} aria-hidden="true" />
          </Link>
        </div>
        <FilterSidebar
          activeStatuses={activeStatuses}
          activeCategories={activeCategories}
        />
        {queryError ? (
          <div role="alert" className="m-5 alert-error">
            We couldn’t load your community’s reports. Please refresh to try
            again.
          </div>
        ) : (
          <IssueTable
            issues={issueList}
            emptyMessage={
              profile.is_diaspora && !watchlistLgaIds.length
                ? 'Watch a community to see its reports here'
                : 'No reports match this view'
            }
            emptyHint={
              profile.is_diaspora && !watchlistLgaIds.length
                ? 'Open any public report and choose “Watch”.'
                : 'Try clearing filters, or be the first to report an issue in your area.'
            }
          />
        )}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-canvas px-5 py-3 text-sm text-ink-2">
          <span>
            <span className="mono text-ink">{total}</span> matching report
            {total === 1 ? '' : 's'} · Page{' '}
            <span className="mono text-ink">{currentPage}</span>
          </span>
          <div className="flex gap-2">
            {currentPage > 1 && (
              <Link
                className="button button-secondary button-sm"
                href={pageHref(currentPage - 1)}
              >
                Previous
              </Link>
            )}
            {currentPage * 20 < total && (
              <Link
                className="button button-secondary button-sm"
                href={pageHref(currentPage + 1)}
              >
                Next
              </Link>
            )}
          </div>
        </div>
      </section>
      <p className="callout callout-neutral mt-6 text-[14.5px]">
        <strong>High priority shows community support, not a promise of
        action.</strong>{' '}
        Each issue’s timeline shows any official response and whether residents
        have verified a fix.
      </p>
    </div>
  )
}
