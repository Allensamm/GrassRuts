import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import Link from '@/components/ui/Link'
import { CheckCircle2, ChevronRight, MapPinned, Tags } from 'lucide-react'
import AgencyBar from '@/components/layout/AgencyBar'
import PageIntro from '@/components/ui/PageIntro'
import { StatusBadge } from '@/components/ui/Badge'
import CategoryIcon from '@/components/ui/CategoryIcon'
import SupportMeter from '@/components/ui/SupportMeter'
import { describeCoverage } from '@/lib/agency-scope'
import { getGovernmentContext, issueScope } from '@/lib/government'
import { one, pageNumber } from '@/lib/relations'
import { formatDate, issueRef } from '@/lib/utils'

const PAGE_SIZE = 25

const VIEWS = {
  response: {
    label: 'Needs a response',
    statuses: ['high_priority'],
    dot: 'var(--st-high-dot)',
    empty: 'No issue in your coverage has reached the support threshold.',
  },
  progress: {
    label: 'In progress',
    statuses: ['in_review'],
    dot: 'var(--st-review-dot)',
    empty: 'Nothing is marked as in progress.',
  },
  reported: {
    label: 'Below threshold',
    statuses: ['pending'],
    dot: 'var(--st-pending-dot)',
    empty: 'No newly reported issues in your coverage.',
  },
  closed: {
    label: 'Resolved',
    statuses: ['resolved', 'verified'],
    dot: 'var(--st-verified-dot)',
    empty: 'No resolved issues yet.',
  },
} as const
type View = keyof typeof VIEWS

export default async function GovernmentDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; page?: string }>
}) {
  const sp = await searchParams
  const view: View = sp.view && sp.view in VIEWS ? (sp.view as View) : 'response'
  const page = pageNumber(sp.page)
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/government')

  const context = await getGovernmentContext(supabase, user.id)
  if (!context) redirect('/government')
  const { govUser, agency, coverage } = context

  const scope = issueScope(context)
  const countFor = (statuses: readonly string[]) => {
    let q = supabase
      .from('issues')
      .select('id', { count: 'exact', head: true })
      .in('status', statuses)
    if (scope.or) q = q.or(scope.or)
    if (scope.lgaIds) q = q.in('lga_id', scope.lgaIds)
    return q
  }

  let listQuery = supabase
    .from('issues')
    .select(
      'id, title, status, report_count, threshold, created_at, community, categories(slug, name), lgas(name, states(name))',
      { count: 'exact' },
    )
    .in('status', VIEWS[view].statuses)
  if (scope.or) listQuery = listQuery.or(scope.or)
  if (scope.lgaIds) listQuery = listQuery.in('lga_id', scope.lgaIds)

  const [list, ...counts] = await Promise.all([
    listQuery
      .order(view === 'closed' ? 'updated_at' : 'report_count', {
        ascending: false,
      })
      .order('created_at', { ascending: false })
      .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1),
    ...(Object.keys(VIEWS) as View[]).map(async (key) => {
      const { count } = await countFor(VIEWS[key].statuses)
      return count ?? 0
    }),
  ])
  const countByView = Object.fromEntries(
    (Object.keys(VIEWS) as View[]).map((key, i) => [key, counts[i]]),
  ) as Record<View, number>

  // Coverage summary
  let areaSummary = 'Your assigned area'
  let categorySummary = 'All categories'
  if (coverage) {
    let stateNames: string[] = []
    if (!coverage.allAreas && coverage.lgaIds.size) {
      const { data: lgas } = await supabase
        .from('lgas')
        .select('states(name)')
        .in('id', [...coverage.lgaIds])
      stateNames = [
        ...new Set(
          (lgas ?? [])
            .map((l) => one(l.states as unknown as { name: string } | null)?.name)
            .filter((n): n is string => Boolean(n)),
        ),
      ]
    }
    areaSummary = describeCoverage({
      allAreas: coverage.allAreas,
      lgaCount: coverage.lgaIds.size,
      stateNames,
    })
    if (!coverage.allCategories) {
      const { data: cats } = await supabase
        .from('categories')
        .select('name')
        .in('id', [...coverage.categoryIds])
      categorySummary = (cats ?? []).map((c) => c.name).join(', ') || 'None'
    }
  }

  const issues = list.data ?? []
  const total = list.count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  type Cat = { slug?: string; name: string } | null
  type Lga = { name: string; states?: { name: string } | null } | null

  return (
    <div className="flex-1 bg-canvas">
      <AgencyBar
        name={govUser.full_name}
        department={agency?.name ?? govUser.department}
      />
      <main className="site-container py-8">
        <PageIntro
          eyebrow={agency?.name ?? 'Your jurisdiction'}
          title="Issues in your coverage"
          description="Every public issue in the areas and categories assigned to your agency, plus any issue Grassruts has assigned to you directly. Responses you post appear on the issue’s public timeline."
        />

        <div className="mb-6 flex flex-wrap gap-x-6 gap-y-2 text-[14px] text-ink-2">
          <span className="flex items-center gap-2">
            <MapPinned size={16} className="text-ink-3" aria-hidden="true" />
            <span className="font-semibold text-ink">Areas:</span> {areaSummary}
          </span>
          <span className="flex items-center gap-2">
            <Tags size={16} className="text-ink-3" aria-hidden="true" />
            <span className="font-semibold text-ink">Categories:</span>{' '}
            {categorySummary}
          </span>
        </div>

        <nav
          aria-label="Issue status"
          className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4"
        >
          {(Object.keys(VIEWS) as View[]).map((key) => (
            <Link
              key={key}
              href={`/government/dashboard?view=${key}`}
              aria-current={view === key ? 'page' : undefined}
              className={`kpi block transition-colors hover:border-ink-3 ${
                view === key ? 'border-ink shadow-[inset_0_-3px_0_var(--brand)]' : ''
              }`}
            >
              <span className="kpi-label">
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ background: VIEWS[key].dot }}
                  aria-hidden="true"
                />
                {VIEWS[key].label}
              </span>
              <span className="kpi-value block" data-count={countByView[key]}>
                {countByView[key].toLocaleString('en-NG')}
              </span>
            </Link>
          ))}
        </nav>

        <section className="panel overflow-hidden" aria-labelledby="queue-heading">
          <div className="panel-header">
            <h2 id="queue-heading">{VIEWS[view].label}</h2>
            <span className="text-[12.5px] text-ink-3">
              {view === 'closed' ? 'Most recent first' : 'Most supported first'}
            </span>
          </div>
          {list.error ? (
            <p className="panel-body text-ink-2">
              Issues could not be loaded. Refresh the page to try again.
            </p>
          ) : !issues.length ? (
            <div className="px-6 py-16 text-center">
              <CheckCircle2 size={28} className="mx-auto text-brand" aria-hidden="true" />
              <p className="mt-3 font-semibold text-ink">Nothing here</p>
              <p className="mt-1 text-sm text-ink-2">{VIEWS[view].empty}</p>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {issues.map((issue) => {
                const cat = one(issue.categories as unknown as Cat | Cat[])
                const lga = one(issue.lgas as unknown as Lga | Lga[])
                return (
                  <li key={issue.id}>
                    <Link
                      href={`/government/issues/${issue.id}`}
                      className="group grid items-center gap-3 px-5 py-4 hover:bg-canvas md:grid-cols-[minmax(0,1fr)_170px_150px_24px] md:gap-6"
                    >
                      <div className="min-w-0">
                        <p className="mono text-[12px] text-ink-3">
                          {issueRef(issue.id)} · {formatDate(issue.created_at)}
                        </p>
                        <p className="mt-0.5 font-semibold leading-snug text-ink group-hover:underline">
                          {issue.title}
                        </p>
                        <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[13.5px] text-ink-2">
                          <CategoryIcon category={cat} size={14} className="text-ink-3" />
                          {cat?.name ?? 'Other'}
                          {lga?.name &&
                            ` · ${[issue.community, lga.name, lga.states?.name]
                              .filter(Boolean)
                              .join(', ')}`}
                        </p>
                      </div>
                      <StatusBadge status={issue.status} />
                      <SupportMeter count={issue.report_count} threshold={issue.threshold} />
                      <ChevronRight size={16} className="hidden text-ink-3 md:block" aria-hidden="true" />
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
          {pages > 1 && (
            <div className="panel-footer flex items-center justify-between text-[14px]">
              <span className="text-ink-2">
                Page {page} of {pages}
              </span>
              <span className="flex gap-2">
                {page > 1 && (
                  <Link
                    href={`/government/dashboard?view=${view}&page=${page - 1}`}
                    className="button button-secondary button-sm"
                  >
                    Previous
                  </Link>
                )}
                {page < pages && (
                  <Link
                    href={`/government/dashboard?view=${view}&page=${page + 1}`}
                    className="button button-secondary button-sm"
                  >
                    Next
                  </Link>
                )}
              </span>
            </div>
          )}
        </section>
        <p className="mt-4 text-[13.5px] text-ink-3">
          Coverage is set by Grassruts when your agency is onboarded. If an
          area or category is missing, contact gov@grassrut.com.
        </p>
      </main>
    </div>
  )
}
