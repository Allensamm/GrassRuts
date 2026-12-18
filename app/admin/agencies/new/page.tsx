import Link from '@/components/ui/Link'
import { requireAdmin } from '@/lib/admin/auth'
import { getAgencies, getCategoryOptions, getStatesWithLgas } from '@/lib/admin/data'
import PageIntro from '@/components/ui/PageIntro'
import MigrationNotice from '@/components/admin/MigrationNotice'
import AgencyForm from '@/components/admin/AgencyForm'
import { createAgencyAction } from '../../actions'

export default async function NewAgencyPage() {
  await requireAdmin()
  const [states, categories, { missing }] = await Promise.all([
    getStatesWithLgas(),
    getCategoryOptions(),
    getAgencies(),
  ])
  return (
    <>
      <nav aria-label="Breadcrumb" className="breadcrumb mb-4">
        <Link href="/admin/agencies">Agencies</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">Onboard</span>
      </nav>
      <PageIntro
        title="Onboard an agency"
        description="Give a public body access to the agency portal. Choose exactly which LGAs and categories its staff can see. Everything else stays hidden from them."
      />
      {missing ? (
        <MigrationNotice />
      ) : (
        <div className="max-w-5xl">
          <AgencyForm
            mode="create"
            action={createAgencyAction}
            states={states}
            categories={categories.map((c) => ({ id: c.id, name: c.name }))}
          />
        </div>
      )}
    </>
  )
}
