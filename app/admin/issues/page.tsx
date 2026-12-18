import Link from '@/components/ui/Link'
import { ChevronRight, EyeOff, Flag, Search } from 'lucide-react'
import { requireAdmin } from '@/lib/admin/auth'
import {
  getAgencies,
  getCategoryOptions,
  isMissingSchema,
  lgaLabel,
  UUID_RE,
} from '@/lib/admin/data'
import { moderationStatus } from '@/lib/review'
import { createAdminClient } from '@/lib/supabase/admin'
import { one, pageNumber } from '@/lib/relations'
import { formatDate, issueRef } from '@/lib/utils'
import PageIntro from '@/components/ui/PageIntro'
import { StatusBadge } from '@/components/ui/Badge'
import CategoryIcon from '@/components/ui/CategoryIcon'
import SupportMeter from '@/components/ui/SupportMeter'
import MigrationNotice from '@/components/admin/MigrationNotice'

const PAGE_SIZE = 30
const STATUSES = [
  ['pending', 'Reported'],
  ['high_priority', 'High priority'],
  ['in_review', 'Under review'],
  ['resolved', 'Awaiting verification'],
  ['verified', 'Community verified'],
] as const
const VISIBILITY = [
  ['held', 'Held for review'],
  ['rejected', 'Rejected'],
  ['published', 'Public'],
] as const

type Search = {
  q?: string
  status?: string
  state?: string
  category?: string
  agency?: string
  flagged?: string
  review?: string
  sort?: string
  page?: string
  deleted?: string
}

export default async function AdminIssuesPage({
  searchParams,
}: {
  searchParams: Promise<Search>
}) {
  await requireAdmin()
  const sp = await searchParams
  const db = createAdminClient()
  const page = pageNumber(sp.page)
  const q = (sp.q ?? '').trim().slice(0, 100)
  const status = STATUSES.some(([s]) => s === sp.status) ? (sp.status ?? '') : ''
  const stateId = /^\d+$/.test(sp.state ?? '') ? Number(sp.state) : null
  const categoryId = /^\d+$/.test(sp.category ?? '') ? Number(sp.category) : null
  const agency =
    sp.agency === 'none' || UUID_RE.test(sp.agency ?? '') ? sp.agency! : ''
  const flagged = sp.flagged === '1'
  const review = VISIBILITY.some(([v]) => v === sp.review) ? (sp.review ?? '') : ''
  const sort = sp.sort === 'support' ? 'support' : 'newest'

  const [{ data: states }, categories, { agencies, missing }] =
    await Promise.all([
      db.from('states').select('id, name').order('name'),
      getCategoryOptions(),
      getAgencies(),
    ])
  const agencyName = new Map(agencies.map((a) => [a.id, a.name]))

  let query = db
    .from('issues')
    .select(
      '*, category:categories(id, name, slug), lga:lgas(name, state:states(name))',
      { count: 'exact' },
    )
  if (q) query = query.ilike('title', `%${q.replace(/[\\%_]/g, '\\$&')}%`)
  if (status) query = query.eq('status', status)
  if (categoryId) query = query.eq('category_id', categoryId)
  if (flagged) query = query.not('flagged_reason', 'is', null)
  if (review) query = query.eq('moderation_status', review)
  if (agency && !missing)
    query =
      agency === 'none'
        ? query.is('assigned_agency_id', null)
        : query.eq('assigned_agency_id', agency)
  if (stateId) {
    const { data: lgas } = await db
      .from('lgas')
      .select('id')
      .eq('state_id', stateId)
    query = query.in(
      'lga_id',
      (lgas ?? []).map((l) => l.id).concat(-1),
    )
  }
  query =
    sort === 'support'
      ? query.order('report_count', { ascending: false })
      : query.order('created_at', { ascending: false })
  const { data: issues, count, error } = await query.range(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE - 1,
  )

  const total = count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const params = new URLSearchParams(
    Object.entries({
      q,
      status,
      state: stateId ? String(stateId) : '',
      category: categoryId ? String(categoryId) : '',
      agency,
      flagged: flagged ? '1' : '',
      review,
      sort: sort === 'support' ? 'support' : '',
    }).filter((entry): entry is [string, string] => Boolean(entry[1])),
  )
  const pageHref = (n: number) => {
    const next = new URLSearchParams(params)
    next.set('page', String(n))
    return `/admin/issues?${next}`
  }
  const filtered = params.toString() !== ''

  return (
    <>
      <PageIntro
        eyebrow="Admin console"
        title="Issues"
        description="Every issue on the platform, including those below the threshold. Open one to change its status, assign it to an agency, edit its text or remove it."
      />
      {missing && <MigrationNotice />}
      {sp.deleted === '1' && (
        <p className="alert-success mb-5" role="status">
          The issue was deleted.
        </p>
      )}

      <form
        action="/admin/issues"
        className="panel mb-5 grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]"
        role="search"
      >
        <div className="field">
          <label htmlFor="f-q" className="field-label">
            Search titles
          </label>
          <div className="relative">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3"
              aria-hidden="true"
            />
            <input
              id="f-q"
              name="q"
              type="search"
              defaultValue={q}
              maxLength={100}
              className="input pl-9"
            />
          </div>
        </div>
        <div className="field">
          <label htmlFor="f-status" className="field-label">
            Status
          </label>
          <select id="f-status" name="status" defaultValue={status} className="select">
            <option value="">Any status</option>
            {STATUSES.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-state" className="field-label">
            State
          </label>
          <select id="f-state" name="state" defaultValue={stateId ?? ''} className="select">
            <option value="">All states</option>
            {(states ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-category" className="field-label">
            Category
          </label>
          <select id="f-category" name="category" defaultValue={categoryId ?? ''} className="select">
            <option value="">All categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="f-agency" className="field-label">
            Assigned to
          </label>
          <select
            id="f-agency"
            name="agency"
            defaultValue={agency}
            className="select"
            disabled={missing}
          >
            <option value="">Anyone or no one</option>
            <option value="none">Not assigned</option>
            {agencies.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 md:col-span-2 xl:col-span-5">
          <label className="check -ml-2">
            <input type="checkbox" name="flagged" value="1" defaultChecked={flagged} />
            <Flag size={14} className="text-error" aria-hidden="true" />
            Flagged for review only
          </label>
          <label className="flex items-center gap-2 text-[14.5px] text-ink">
            Show
            <select name="review" defaultValue={review} className="select min-h-9 w-auto py-1.5">
              <option value="">All issues</option>
              {VISIBILITY.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[14.5px] text-ink">
            Sort by
            <select name="sort" defaultValue={sort} className="select min-h-9 w-auto py-1.5">
              <option value="newest">Newest first</option>
              <option value="support">Most supported</option>
            </select>
          </label>
          <div className="ml-auto flex gap-2">
            {filtered && (
              <Link href="/admin/issues" className="button button-ghost button-sm">
                Clear
              </Link>
            )}
            <button className="button button-primary button-sm">Apply filters</button>
          </div>
        </div>
      </form>

      <section className="panel overflow-hidden" aria-labelledby="results-heading">
        <div className="panel-header">
          <h2 id="results-heading">
            <span className="mono">{total.toLocaleString('en-NG')}</span>{' '}
            {total === 1 ? 'issue' : 'issues'}
            {filtered ? ' match' : ''}
          </h2>
          <span className="text-[12.5px] text-ink-3">
            {sort === 'support' ? 'Most supported first' : 'Newest first'}
          </span>
        </div>
        {review && isMissingSchema(error) ? (
          <div className="panel-body">
            <MigrationNotice feature="review" />
          </div>
        ) : error ? (
          <p className="panel-body text-ink-2">Issues could not be loaded.</p>
        ) : !issues?.length ? (
          <p className="panel-body text-center text-ink-2">
            No issues match these filters.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[960px]">
              <thead>
                <tr>
                  <th scope="col">Issue</th>
                  <th scope="col">Category</th>
                  <th scope="col">Status</th>
                  <th scope="col">Support</th>
                  <th scope="col">Assigned to</th>
                  <th scope="col">Reported</th>
                  <th scope="col">
                    <span className="sr-only">Open</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {issues.map((issue) => {
                  const category = one(issue.category as { name: string; slug: string } | null)
                  const place = lgaLabel(issue.lga)
                  const visibility = moderationStatus(issue)
                  return (
                    <tr key={issue.id}>
                      <td className="max-w-[360px]">
                        <p className="mono flex items-center gap-1.5 text-[12px] text-ink-3">
                          {issueRef(issue.id)}
                          {issue.flagged_reason && (
                            <span className="inline-flex items-center gap-1 text-error">
                              <Flag size={12} aria-hidden="true" /> Flagged
                            </span>
                          )}
                          {visibility !== 'published' && (
                            <span className="inline-flex items-center gap-1 text-[var(--st-high-fg)]">
                              <EyeOff size={12} aria-hidden="true" />
                              {visibility === 'held' ? 'Held' : 'Rejected'}
                            </span>
                          )}
                        </p>
                        <Link
                          href={`/admin/issues/${issue.id}`}
                          className="mt-0.5 block font-semibold leading-snug text-ink hover:underline"
                        >
                          {issue.title}
                        </Link>
                        <p className="mt-0.5 truncate text-[13px] text-ink-2">
                          {[issue.community, place.name, place.state]
                            .filter(Boolean)
                            .join(', ')}
                        </p>
                      </td>
                      <td>
                        <span className="flex items-center gap-1.5 whitespace-nowrap text-[14px] text-ink-2">
                          <CategoryIcon category={category} size={14} className="text-ink-3" />
                          {category?.name ?? 'Other'}
                        </span>
                      </td>
                      <td>
                        <StatusBadge status={issue.status} />
                      </td>
                      <td className="min-w-[140px]">
                        <SupportMeter count={issue.report_count} threshold={issue.threshold} />
                      </td>
                      <td className="text-[14px] text-ink-2">
                        {issue.assigned_agency_id
                          ? (agencyName.get(issue.assigned_agency_id) ?? 'Unknown agency')
                          : <span className="text-ink-3">—</span>}
                      </td>
                      <td className="mono whitespace-nowrap text-[13px] text-ink-2">
                        {formatDate(issue.created_at)}
                      </td>
                      <td>
                        <Link
                          href={`/admin/issues/${issue.id}`}
                          className="flex h-8 w-8 items-center justify-center rounded-[4px] text-ink-3 hover:bg-canvas hover:text-ink"
                          aria-label={`Manage ${issue.title}`}
                        >
                          <ChevronRight size={16} aria-hidden="true" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="panel-footer flex items-center justify-between text-[14px]">
            <span className="text-ink-2">
              Page {page} of {pages}
            </span>
            <span className="flex gap-2">
              {page > 1 && (
                <Link href={pageHref(page - 1)} className="button button-secondary button-sm">
                  Previous
                </Link>
              )}
              {page < pages && (
                <Link href={pageHref(page + 1)} className="button button-secondary button-sm">
                  Next
                </Link>
              )}
            </span>
          </div>
        )}
      </section>
    </>
  )
}
