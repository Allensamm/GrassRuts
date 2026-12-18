import { one, pageNumber } from '@/lib/relations'
import { createClient } from '@/lib/supabase/server'
import PageIntro from '@/components/ui/PageIntro'
import Link from 'next/link'
import { List, Map as MapIcon, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { CATEGORIES, STATUSES } from '@/lib/categories'
import ExploreFilters from '@/components/issues/ExploreFilters'
import ExploreView from '@/components/issues/ExploreView'
import type { IssueStatus } from '@/types'
import type { IssueMapItem } from '@/components/map/IssueMapDynamic'

interface Props {
  searchParams: Promise<{
    category?: string
    status?: string
    state?: string
    view?: string
    q?: string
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

export default async function ExplorePage({ searchParams }: Props) {
  const {
    category,
    status,
    state: stateFilter,
    view,
    q,
    page,
  } = await searchParams
  const isMapView = view === 'map'
  const supabase = await createClient()

  const { data: states } = await supabase
    .from('states')
    .select('id, name')
    .order('name')

  let query = supabase
    .from('issues')
    .select(
      `
      id, title, description, status, report_count, threshold,
      community, address, created_at, updated_at, lat, lng,
      category:categories(name, icon, slug),
      lga:lgas(name, state:states(id, name))
    `,
      { count: 'exact' },
    )
    .order('report_count', { ascending: false })

  if (status && VALID_STATUSES.includes(status as IssueStatus)) {
    query = query.eq('status', status)
  }

  if (category) {
    const { data: cat } = await supabase
      .from('categories')
      .select('id')
      .eq('slug', category)
      .single()
    query = query.eq('category_id', cat?.id ?? -1)
  }

  if (q?.trim())
    query = query.ilike(
      'title',
      `%${q.trim().slice(0, 100).replace(/[%_]/g, '')}%`,
    )
  if (stateFilter) {
    const { data: lgas } = await supabase
      .from('lgas')
      .select('id')
      .eq('state_id', Number(stateFilter))
    query = query.in(
      'lga_id',
      (lgas ?? []).map((l) => l.id),
    )
  }
  const currentPage = pageNumber(page)
  query = query.range((currentPage - 1) * 24, currentPage * 24 - 1)
  const { data: rawIssues, error, count } = await query

  // Normalise joins and filter by state
  const issues = (rawIssues ?? [])
    .map((issue) => {
      const r = issue
      const cat = one(r.category)
      const lga = one(r.lga)
      const st = one(lga?.state)
      return {
        ...issue,
        category: cat,
        lga: lga ? { ...lga, state: st } : null,
        _category: cat,
        _lga: lga,
        _state: st,
      }
    })
    .filter((issue) => !stateFilter || String(issue._state?.id) === stateFilter)

  // Shape for map
  const mapIssues: IssueMapItem[] = issues.map((issue) => ({
    id: issue.id,
    title: issue.title,
    status: issue.status,
    report_count: issue.report_count,
    threshold: issue.threshold,
    lat: issue.lat ?? null,
    lng: issue.lng ?? null,
    category_icon: issue._category?.icon ?? '❓',
    category_name: issue._category?.name ?? 'Other',
    lga_name: issue._lga?.name ?? '',
  }))

  const total = count ?? 0
  const firstShown = total === 0 ? 0 : (currentPage - 1) * 24 + 1
  const lastShown = Math.min(currentPage * 24, total)
  const baseParams = {
    ...(category ? { category } : {}),
    ...(status ? { status } : {}),
    ...(stateFilter ? { state: stateFilter } : {}),
    ...(q ? { q } : {}),
  }
  const viewHref = (v?: string) => {
    const p = new URLSearchParams({ ...baseParams, ...(v ? { view: v } : {}) })
    const qs = p.toString()
    return `/explore${qs ? `?${qs}` : ''}`
  }
  const pageHref = (n: number) =>
    `/explore?${new URLSearchParams({ ...baseParams, ...(view ? { view } : {}), page: String(n) })}`
  const activeStateName = states?.find((s) => String(s.id) === stateFilter)
    ?.name
  const activeCategoryName = CATEGORIES.find((c) => c.slug === category)?.name
  const activeStatusName = STATUSES.find((s) => s.value === status)?.label
  const summary = [activeStatusName, activeCategoryName, activeStateName]
    .filter(Boolean)
    .join(' · ')

  const filters = (prefix: string) => (
    <ExploreFilters
      states={states ?? []}
      activeCategory={category}
      activeStatus={status}
      activeState={stateFilter}
      idPrefix={prefix}
    />
  )

  return (
    <>
      <div className="page-header">
        <div className="site-container pt-7 pb-8">
          <nav aria-label="Breadcrumb" className="breadcrumb">
            <Link href="/">Home</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Public reports</span>
          </nav>
          <PageIntro
            title="Public reports"
            description="Every issue reported on Grassruts, with its current status and how many residents back it. Anyone can browse. You need an account to report or add support."
            action={
              <Link href="/report" className="button button-primary">
                <Plus size={18} aria-hidden="true" /> Report an issue
              </Link>
            }
          />
          <form
            action="/explore"
            role="search"
            className="flex flex-col gap-3 sm:flex-row"
          >
            {category && <input type="hidden" name="category" value={category} />}
            {status && <input type="hidden" name="status" value={status} />}
            {stateFilter && (
              <input type="hidden" name="state" value={stateFilter} />
            )}
            {view && <input type="hidden" name="view" value={view} />}
            <label className="relative flex-1">
              <span className="sr-only">Search issue titles</span>
              <Search
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3"
                aria-hidden="true"
              />
              <input
                name="q"
                type="search"
                defaultValue={q}
                maxLength={100}
                placeholder="Search by road, community or issue"
                className="input pl-10"
              />
            </label>
            <button className="button button-primary">Search</button>
          </form>
        </div>
      </div>

      <div className="site-container grid gap-8 py-8 lg:grid-cols-[248px_minmax(0,1fr)]">
        <aside className="hidden lg:block" aria-label="Filters">
          <div className="sticky top-6">{filters('desktop')}</div>
        </aside>

        <section aria-labelledby="results-heading" className="min-w-0">
          <details className="panel mb-4 lg:hidden">
            <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 font-semibold">
              <SlidersHorizontal size={16} aria-hidden="true" /> Filters
              {summary && (
                <span className="truncate text-sm font-normal text-ink-2">
                  · {summary}
                </span>
              )}
            </summary>
            <div className="border-t border-line p-4">{filters('mobile')}</div>
          </details>

          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="results-heading" className="text-[18px]">
                {total.toLocaleString('en-NG')} report{total === 1 ? '' : 's'}
                {q && (
                  <span className="font-normal text-ink-2">
                    {' '}
                    matching “{q.slice(0, 100)}”
                  </span>
                )}
              </h2>
              <p className="mt-0.5 text-[13.5px] text-ink-3">
                {summary ? `${summary} · ` : ''}Sorted by most supported
              </p>
            </div>
            <div
              className="inline-flex rounded-[6px] border border-line-strong bg-white p-0.5"
              role="group"
              aria-label="View"
            >
              {[
                { v: undefined, label: 'List', Icon: List },
                { v: 'map', label: 'Map', Icon: MapIcon },
              ].map(({ v, label, Icon }) => {
                const active = v === 'map' ? isMapView : !isMapView
                return (
                  <Link
                    key={label}
                    href={viewHref(v)}
                    scroll={false}
                    aria-current={active ? 'true' : undefined}
                    className={`flex min-h-9 items-center gap-1.5 rounded-[4px] px-3 text-sm font-semibold ${
                      active ? 'bg-ink text-white' : 'text-ink-2 hover:text-ink'
                    }`}
                  >
                    <Icon size={15} aria-hidden="true" /> {label}
                  </Link>
                )
              })}
            </div>
          </div>

          {error && (
            <p role="alert" className="alert-error mb-4">
              Reports could not be loaded. Please refresh to try again.
            </p>
          )}

          <ExploreView
            issues={issues}
            mapIssues={mapIssues}
            isMapView={isMapView}
          />

          {total > 0 && (
            <nav
              aria-label="Report pages"
              className="mt-5 flex flex-wrap items-center justify-between gap-3 text-sm text-ink-2"
            >
              <span>
                Showing{' '}
                <span className="mono text-ink">
                  {firstShown}–{lastShown}
                </span>{' '}
                of <span className="mono text-ink">{total}</span>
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
                {currentPage * 24 < total && (
                  <Link
                    className="button button-secondary button-sm"
                    href={pageHref(currentPage + 1)}
                  >
                    Next
                  </Link>
                )}
              </div>
            </nav>
          )}
        </section>
      </div>
    </>
  )
}
