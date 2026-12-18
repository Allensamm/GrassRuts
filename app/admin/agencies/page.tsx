import Link from '@/components/ui/Link'
import { Building2, ChevronRight, Plus } from 'lucide-react'
import { requireAdmin } from '@/lib/admin/auth'
import {
  getAgencies,
  getCategoryOptions,
  getStatesWithLgas,
  stateNamesFor,
} from '@/lib/admin/data'
import { describeCoverage } from '@/lib/agency-scope'
import PageIntro from '@/components/ui/PageIntro'
import MigrationNotice from '@/components/admin/MigrationNotice'

export default async function AdminAgenciesPage() {
  await requireAdmin()
  const [{ agencies, missing }, states, categories] = await Promise.all([
    getAgencies(),
    getStatesWithLgas(),
    getCategoryOptions(),
  ])
  const categoryName = new Map(categories.map((c) => [c.id, c.name]))

  return (
    <>
      <PageIntro
        eyebrow="Admin console"
        title="Agencies"
        description="Public bodies with access to the agency portal. Each agency only sees issues in the areas and categories you give it, plus issues you assign to it."
        action={
          !missing && (
            <Link href="/admin/agencies/new" className="button button-primary">
              <Plus size={17} aria-hidden="true" /> Onboard agency
            </Link>
          )
        }
      />
      {missing && <MigrationNotice />}

      <section className="panel overflow-hidden" aria-labelledby="agencies-heading">
        <div className="panel-header">
          <h2 id="agencies-heading">
            <span className="mono">{agencies.length}</span>{' '}
            {agencies.length === 1 ? 'agency' : 'agencies'}
          </h2>
        </div>
        {!agencies.length ? (
          <div className="px-6 py-14 text-center">
            <Building2 size={28} className="mx-auto text-ink-3" aria-hidden="true" />
            <p className="mt-3 font-semibold text-ink">No agencies yet</p>
            <p className="mt-1 text-sm text-ink-2">
              Onboard a ministry, council or utility to give its staff access.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="data-table min-w-[820px]">
              <thead>
                <tr>
                  <th scope="col">Agency</th>
                  <th scope="col">Areas</th>
                  <th scope="col">Categories</th>
                  <th scope="col">Staff</th>
                  <th scope="col">Status</th>
                  <th scope="col"><span className="sr-only">Open</span></th>
                </tr>
              </thead>
              <tbody>
                {agencies.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <Link href={`/admin/agencies/${a.id}`} className="font-semibold text-ink hover:underline">
                        {a.name}
                      </Link>
                      {a.sector && <p className="mt-0.5 text-[13px] text-ink-2">{a.sector}</p>}
                    </td>
                    <td className="text-[14px] text-ink-2">
                      {describeCoverage({
                        allAreas: a.covers_all_areas,
                        lgaCount: a.lgaIds.length,
                        stateNames: stateNamesFor(a.lgaIds, states),
                      })}
                    </td>
                    <td className="max-w-[240px] text-[14px] text-ink-2">
                      {a.covers_all_categories
                        ? 'All categories'
                        : a.categoryIds.map((id) => categoryName.get(id)).filter(Boolean).join(', ') || 'None'}
                    </td>
                    <td className="mono text-[14px]">{a.staffCount}</td>
                    <td>
                      <span className="tag" data-status={a.is_active ? 'verified' : undefined}>
                        {a.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      <Link
                        href={`/admin/agencies/${a.id}`}
                        className="flex h-8 w-8 items-center justify-center rounded-[4px] text-ink-3 hover:bg-canvas hover:text-ink"
                        aria-label={`Manage ${a.name}`}
                      >
                        <ChevronRight size={16} aria-hidden="true" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  )
}
