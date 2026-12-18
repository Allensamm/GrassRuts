import Link from '@/components/ui/Link'
import { notFound } from 'next/navigation'
import { Power, UserCheck, UserX } from 'lucide-react'
import { requireAdmin } from '@/lib/admin/auth'
import {
  getCategoryOptions,
  getStatesWithLgas,
  isMissingSchema,
  stateNamesFor,
  UUID_RE,
} from '@/lib/admin/data'
import { describeCoverage } from '@/lib/agency-scope'
import { createAdminClient } from '@/lib/supabase/admin'
import { formatDate, issueRef } from '@/lib/utils'
import PageIntro from '@/components/ui/PageIntro'
import { StatusBadge } from '@/components/ui/Badge'
import MigrationNotice from '@/components/admin/MigrationNotice'
import AgencyForm from '@/components/admin/AgencyForm'
import { AddStaffForm, StaffLinkButton } from '@/components/admin/StaffForms'
import {
  addStaffAction,
  setAgencyActiveAction,
  setStaffActiveAction,
  staffLinkAction,
  updateAgencyAction,
} from '../../actions'

export default async function AgencyPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  await requireAdmin()
  const { id } = await params
  if (!UUID_RE.test(id)) notFound()
  const db = createAdminClient()

  const { data: agency, error } = await db
    .from('agencies')
    .select('*, agency_lgas(lga_id), agency_categories(category_id)')
    .eq('id', id)
    .maybeSingle()
  if (isMissingSchema(error)) return <MigrationNotice />
  if (!agency) notFound()

  const [states, categories, { data: staff }, { data: assigned }] =
    await Promise.all([
      getStatesWithLgas(),
      getCategoryOptions(),
      db
        .from('government_users')
        .select('id, full_name, email, role, is_active, created_at')
        .eq('agency_id', id)
        .order('created_at'),
      db
        .from('issues')
        .select('id, title, status, created_at')
        .eq('assigned_agency_id', id)
        .order('created_at', { ascending: false })
        .limit(20),
    ])

  const lgaIds = (agency.agency_lgas ?? []).map((l: { lga_id: number }) => l.lga_id)
  const categoryIds = (agency.agency_categories ?? []).map(
    (c: { category_id: number }) => c.category_id,
  )
  const coverage = describeCoverage({
    allAreas: agency.covers_all_areas,
    lgaCount: lgaIds.length,
    stateNames: stateNamesFor(lgaIds, states),
  })

  return (
    <>
      <nav aria-label="Breadcrumb" className="breadcrumb mb-4">
        <Link href="/admin/agencies">Agencies</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{agency.name}</span>
      </nav>
      <PageIntro
        eyebrow={
          <>
            <span
              className={`h-2 w-2 rounded-full ${agency.is_active ? 'bg-brand' : 'bg-ink-3'}`}
              aria-hidden="true"
            />
            {agency.is_active ? 'Active agency' : 'Inactive: staff cannot sign in'}
          </>
        }
        title={agency.name}
        description={`${coverage} · ${
          agency.covers_all_categories
            ? 'all categories'
            : `${categoryIds.length} ${categoryIds.length === 1 ? 'category' : 'categories'}`
        } · onboarded ${formatDate(agency.created_at)}`}
        action={
          <form action={setAgencyActiveAction.bind(null, agency.id, !agency.is_active)}>
            <button
              className={`button ${agency.is_active ? 'button-danger' : 'button-primary'} button-sm`}
            >
              <Power size={15} aria-hidden="true" />
              {agency.is_active ? 'Deactivate agency' : 'Reactivate agency'}
            </button>
          </form>
        }
      />

      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-6">
          <section className="panel" aria-labelledby="staff-heading">
            <div className="panel-header">
              <h2 id="staff-heading">Staff accounts</h2>
              <span className="text-[12.5px] text-ink-3">Sign in at /government</span>
            </div>
            {staff?.length ? (
              <ul className="divide-y divide-line">
                {staff.map((s) => (
                  <li key={s.id} className="px-5 py-4">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-ink">
                          {s.full_name}
                          {!s.is_active && (
                            <span className="ml-2 text-[13px] font-normal text-ink-3">Deactivated</span>
                          )}
                        </p>
                        <p className="text-[13.5px] text-ink-2">
                          {s.email}
                          {s.role && ` · ${s.role}`}
                        </p>
                      </div>
                      <form action={setStaffActiveAction.bind(null, s.id, !s.is_active)}>
                        <button className="button button-ghost button-sm">
                          {s.is_active ? (
                            <><UserX size={14} aria-hidden="true" /> Deactivate</>
                          ) : (
                            <><UserCheck size={14} aria-hidden="true" /> Reactivate</>
                          )}
                        </button>
                      </form>
                    </div>
                    {s.is_active && (
                      <div className="mt-1">
                        <StaffLinkButton action={staffLinkAction.bind(null, s.id)} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-body text-[14px] text-ink-2">No staff accounts yet.</p>
            )}
            <div className="panel-footer">
              <p className="mb-3 font-semibold text-ink">Add a staff member</p>
              <AddStaffForm action={addStaffAction.bind(null, agency.id)} />
            </div>
          </section>

          <AgencyForm
            mode="edit"
            action={updateAgencyAction.bind(null, agency.id)}
            states={states}
            categories={categories.map((c) => ({ id: c.id, name: c.name }))}
            initial={{
              name: agency.name,
              sector: agency.sector,
              contact_email: agency.contact_email,
              contact_phone: agency.contact_phone,
              notes: agency.notes,
              covers_all_areas: agency.covers_all_areas,
              covers_all_categories: agency.covers_all_categories,
              lgaIds,
              categoryIds,
            }}
          />
        </div>

        <aside className="space-y-4">
          <section className="panel overflow-hidden" aria-labelledby="assigned-heading">
            <div className="panel-header">
              <h2 id="assigned-heading">Assigned directly</h2>
            </div>
            {assigned?.length ? (
              <ul className="divide-y divide-line">
                {assigned.map((issue) => (
                  <li key={issue.id} className="px-5 py-3">
                    <p className="mono text-[12px] text-ink-3">{issueRef(issue.id)}</p>
                    <Link href={`/admin/issues/${issue.id}`} className="mt-0.5 block text-[14.5px] font-medium text-ink hover:underline">
                      {issue.title}
                    </Link>
                    <div className="mt-1.5"><StatusBadge status={issue.status} /></div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="panel-body text-[14px] text-ink-2">
                No issues assigned outside this agency’s coverage. Assign one
                from its issue page.
              </p>
            )}
          </section>
          <section className="callout callout-info text-[14px]">
            <p className="font-semibold text-ink">How access works</p>
            <p className="mt-1 text-ink-2">
              Staff see an issue when its LGA and category are both in this
              agency’s coverage, or when you assign it here. The same rule is
              enforced by the database when they post a response.
            </p>
          </section>
        </aside>
      </div>
    </>
  )
}
