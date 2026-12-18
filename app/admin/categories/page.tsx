import { requireAdmin } from '@/lib/admin/auth'
import { getCategoryOptions } from '@/lib/admin/data'
import PageIntro from '@/components/ui/PageIntro'
import CategoryIcon from '@/components/ui/CategoryIcon'
import { CategoryRowForm } from '@/components/admin/IssueForms'
import { updateCategoryAction } from '../actions'

export default async function AdminCategoriesPage() {
  await requireAdmin()
  const categories = await getCategoryOptions()
  return (
    <>
      <PageIntro
        eyebrow="Admin console"
        title="Categories"
        description="The names residents choose from when they report, and the authority shown as usually responsible on each issue page."
      />
      <section className="panel overflow-hidden" aria-labelledby="categories-heading">
        <div className="panel-header">
          <h2 id="categories-heading">Report categories</h2>
          <span className="hidden text-[12.5px] text-ink-3 md:inline">
            Name · Usually responsible
          </span>
        </div>
        <ul className="divide-y divide-line">
          {categories.map((c) => (
            <li key={c.id} className="grid gap-3 px-5 py-4 md:grid-cols-[160px_1fr] md:items-start">
              <p className="flex items-center gap-2 pt-2.5 text-[14px] text-ink-2">
                <CategoryIcon slug={c.slug} size={16} className="text-ink-3" />
                <span className="mono text-[12.5px]">{c.slug}</span>
              </p>
              <CategoryRowForm
                action={updateCategoryAction.bind(null, c.id)}
                slug={c.slug}
                initial={{ name: c.name, government_body: c.government_body }}
              />
            </li>
          ))}
        </ul>
        <p className="panel-footer text-[13px] text-ink-3">
          Slugs are fixed because reports and agency coverage refer to them.
        </p>
      </section>
    </>
  )
}
