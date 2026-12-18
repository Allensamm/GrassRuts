import Link from '@/components/ui/Link'
import { requireAdmin } from '@/lib/admin/auth'
import { isMissingSchema } from '@/lib/admin/data'
import { createAdminClient } from '@/lib/supabase/admin'
import { pageNumber } from '@/lib/relations'
import { formatDate, issueRef } from '@/lib/utils'
import PageIntro from '@/components/ui/PageIntro'
import MigrationNotice from '@/components/admin/MigrationNotice'
import { auditLabel } from '@/components/admin/AuditAction'

const PAGE_SIZE = 50

function summary(details: Record<string, unknown>): string {
  const parts: string[] = []
  if (typeof details.from === 'string' && typeof details.to === 'string')
    parts.push(`${details.from.replace('_', ' ')} → ${details.to.replace('_', ' ')}`)
  if (typeof details.name === 'string') parts.push(details.name)
  if (typeof details.email === 'string') parts.push(details.email)
  if (typeof details.title === 'string') parts.push(`“${details.title}”`)
  if (details.all_areas === true) parts.push('all of Nigeria')
  else if (typeof details.lgas === 'number') parts.push(`${details.lgas} LGAs`)
  if (typeof details.note === 'string' && details.note) parts.push(`“${details.note}”`)
  return parts.join(' · ')
}

export default async function AdminActivityPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>
}) {
  await requireAdmin()
  const page = pageNumber((await searchParams).page)
  const { data, count, error } = await createAdminClient()
    .from('admin_audit_log')
    .select('id, actor_email, action, target_type, target_id, details, created_at', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
  const pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE))

  const target = (type: string, id: string | null) => {
    if (!id) return '—'
    if (type === 'issue')
      return (
        <Link href={`/admin/issues/${id}`} className="prose-link mono text-[13px]">
          {issueRef(id)}
        </Link>
      )
    if (type === 'agency')
      return <Link href={`/admin/agencies/${id}`} className="prose-link text-[14px]">Agency</Link>
    if (type === 'category')
      return <Link href="/admin/categories" className="prose-link text-[14px]">Category</Link>
    return id
  }

  return (
    <>
      <PageIntro
        eyebrow="Admin console"
        title="Activity log"
        description="Every change made in the admin console, newest first. Entries cannot be edited or deleted from here."
      />
      {isMissingSchema(error) ? (
        <MigrationNotice />
      ) : (
        <section className="panel overflow-hidden" aria-labelledby="log-heading">
          <div className="panel-header">
            <h2 id="log-heading">
              <span className="mono">{(count ?? 0).toLocaleString('en-NG')}</span> entries
            </h2>
          </div>
          {!data?.length ? (
            <p className="panel-body text-center text-ink-2">Nothing recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="data-table min-w-[820px]">
                <thead>
                  <tr>
                    <th scope="col">When</th>
                    <th scope="col">Change</th>
                    <th scope="col">Target</th>
                    <th scope="col">Details</th>
                    <th scope="col">By</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((row) => (
                    <tr key={row.id}>
                      <td className="mono whitespace-nowrap text-[13px] text-ink-2">
                        {formatDate(row.created_at)}{' '}
                        {new Date(row.created_at).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })}
                      </td>
                      <td className="font-medium text-ink">{auditLabel(row.action)}</td>
                      <td>{target(row.target_type, row.target_id)}</td>
                      <td className="max-w-[320px] truncate text-[14px] text-ink-2">
                        {summary((row.details ?? {}) as Record<string, unknown>) || '—'}
                      </td>
                      <td className="text-[13.5px] text-ink-2">{row.actor_email}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {pages > 1 && (
            <div className="panel-footer flex items-center justify-between text-[14px]">
              <span className="text-ink-2">Page {page} of {pages}</span>
              <span className="flex gap-2">
                {page > 1 && <Link href={`/admin/activity?page=${page - 1}`} className="button button-secondary button-sm">Previous</Link>}
                {page < pages && <Link href={`/admin/activity?page=${page + 1}`} className="button button-secondary button-sm">Next</Link>}
              </span>
            </div>
          )}
        </section>
      )}
    </>
  )
}
