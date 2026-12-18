import Link from '@/components/ui/Link'
import { Search } from 'lucide-react'
import { requireAdmin } from '@/lib/admin/auth'
import { lgaLabel } from '@/lib/admin/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { pageNumber } from '@/lib/relations'
import { formatDate } from '@/lib/utils'
import PageIntro from '@/components/ui/PageIntro'

const PAGE_SIZE = 40

export default async function AdminResidentsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; type?: string; page?: string }>
}) {
  await requireAdmin()
  const sp = await searchParams
  const page = pageNumber(sp.page)
  // Only letters, numbers and email characters reach the PostgREST filter.
  const q = (sp.q ?? '').replace(/[^\p{L}\p{N}@._\- ']/gu, '').trim().slice(0, 80)
  const type = sp.type === 'diaspora' || sp.type === 'resident' ? sp.type : ''

  let query = createAdminClient()
    .from('users')
    .select(
      'id, full_name, email, is_diaspora, is_verified, community, created_at, lga:lgas(name, state:states(name)), reports(count)',
      { count: 'exact' },
    )
    .order('created_at', { ascending: false })
  if (q) query = query.or(`full_name.ilike.*${q}*,email.ilike.*${q}*`)
  if (type) query = query.eq('is_diaspora', type === 'diaspora')
  const { data: residents, count, error } = await query.range(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE - 1,
  )
  const total = count ?? 0
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const href = (n: number) => {
    const p = new URLSearchParams()
    if (q) p.set('q', q)
    if (type) p.set('type', type)
    p.set('page', String(n))
    return `/admin/residents?${p}`
  }

  return (
    <>
      <PageIntro
        eyebrow="Admin console"
        title="Residents"
        description="Everyone with a Grassruts account. Contact details here are private: they never appear on public pages."
      />
      <form action="/admin/residents" role="search" className="panel mb-5 flex flex-wrap items-end gap-4 p-4">
        <div className="field min-w-[240px] flex-1">
          <label htmlFor="r-q" className="field-label">Name or email</label>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input id="r-q" name="q" type="search" defaultValue={q} className="input pl-9" />
          </div>
        </div>
        <div className="field w-full sm:w-56">
          <label htmlFor="r-type" className="field-label">Account type</label>
          <select id="r-type" name="type" defaultValue={type} className="select">
            <option value="">All accounts</option>
            <option value="resident">Residents in Nigeria</option>
            <option value="diaspora">Diaspora (follow only)</option>
          </select>
        </div>
        <button className="button button-primary">Search</button>
      </form>

      <section className="panel overflow-hidden" aria-labelledby="residents-heading">
        <div className="panel-header">
          <h2 id="residents-heading">
            <span className="mono">{total.toLocaleString('en-NG')}</span> {total === 1 ? 'account' : 'accounts'}
          </h2>
        </div>
        {error ? (
          <p className="panel-body text-ink-2">Accounts could not be loaded.</p>
        ) : !residents?.length ? (
          <p className="panel-body text-center text-ink-2">No accounts match.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[820px]">
              <thead>
                <tr>
                  <th scope="col">Name</th>
                  <th scope="col">LGA</th>
                  <th scope="col">Type</th>
                  <th scope="col">Reports</th>
                  <th scope="col">Joined</th>
                </tr>
              </thead>
              <tbody>
                {residents.map((r) => {
                  const place = lgaLabel(r.lga)
                  const reports = (r.reports as unknown as { count: number }[] | null)?.[0]?.count ?? 0
                  return (
                    <tr key={r.id}>
                      <td>
                        <p className="font-semibold text-ink">{r.full_name}</p>
                        <p className="text-[13px] text-ink-2">{r.email ?? 'No email'}</p>
                      </td>
                      <td className="text-[14px] text-ink-2">
                        {[r.community, place.name, place.state].filter(Boolean).join(', ') || '—'}
                      </td>
                      <td className="text-[14px] text-ink-2">{r.is_diaspora ? 'Diaspora' : 'Resident'}</td>
                      <td className="mono text-[14px]">{reports}</td>
                      <td className="mono whitespace-nowrap text-[13px] text-ink-2">{formatDate(r.created_at)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
        {pages > 1 && (
          <div className="panel-footer flex items-center justify-between text-[14px]">
            <span className="text-ink-2">Page {page} of {pages}</span>
            <span className="flex gap-2">
              {page > 1 && <Link href={href(page - 1)} className="button button-secondary button-sm">Previous</Link>}
              {page < pages && <Link href={href(page + 1)} className="button button-secondary button-sm">Next</Link>}
            </span>
          </div>
        )}
      </section>
    </>
  )
}
