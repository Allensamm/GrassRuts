import Link from '@/components/ui/Link'
import { ChevronRight, Inbox, MapPin } from 'lucide-react'
import { StatusBadge } from '@/components/ui/Badge'
import CategoryIcon from '@/components/ui/CategoryIcon'
import SupportMeter from '@/components/ui/SupportMeter'
import { formatDate, issueRef } from '@/lib/utils'

interface Issue {
  id: string
  title: string
  status: string
  report_count: number
  threshold: number
  community: string | null
  address?: string | null
  created_at: string
  category?: { name: string; icon?: string; slug?: string } | null
  lga?: { name: string; state?: { name: string } | null } | null
}

interface IssueTableProps {
  issues: Issue[]
  emptyMessage?: string
  emptyHint?: string
  showState?: boolean
}

function place(issue: Issue, showState: boolean) {
  return [
    issue.community,
    issue.lga?.name,
    showState ? issue.lga?.state?.name : null,
  ]
    .filter(Boolean)
    .join(', ')
}

export default function IssueTable({
  issues,
  emptyMessage = 'No issues found',
  emptyHint = 'Issues reported in this area will appear here.',
  showState = false,
}: IssueTableProps) {
  if (issues.length === 0) {
    return (
      <div className="px-6 py-16 text-center">
        <Inbox size={28} className="mx-auto text-ink-3" aria-hidden="true" />
        <p className="mt-3 font-semibold text-ink">{emptyMessage}</p>
        <p className="mt-1 text-sm text-ink-2">{emptyHint}</p>
      </div>
    )
  }

  return (
    <>
      {/* ── Mobile list ───────────────────────────────────────────── */}
      <ul className="divide-y divide-line md:hidden">
        {issues.map((issue) => (
          <li key={issue.id}>
            <Link
              href={`/issues/${issue.id}`}
              className="flex items-start gap-3 px-4 py-4 active:bg-canvas"
            >
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2 text-[12px] text-ink-3">
                  <span className="mono">{issueRef(issue.id)}</span>
                  <time dateTime={issue.created_at}>
                    {formatDate(issue.created_at)}
                  </time>
                </div>
                <p className="mt-1 font-semibold leading-snug text-ink">
                  {issue.title}
                </p>
                <p className="mt-1 flex items-center gap-1.5 text-[13px] text-ink-2">
                  <CategoryIcon
                    category={issue.category}
                    size={13}
                    className="text-ink-3"
                  />
                  <span className="truncate">
                    {issue.category?.name ?? 'Other'}
                    {place(issue, showState) && ` · ${place(issue, showState)}`}
                  </span>
                </p>
                <div className="mt-3 flex items-center gap-3">
                  <StatusBadge status={issue.status} />
                  <SupportMeter
                    count={issue.report_count}
                    threshold={issue.threshold ?? 50}
                    className="flex-1"
                  />
                </div>
              </div>
              <ChevronRight
                size={16}
                className="mt-6 shrink-0 text-line-strong"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ul>

      {/* ── Desktop table ─────────────────────────────────────────── */}
      <div className="hidden overflow-x-auto md:block">
        <table className="data-table" aria-label="Community issues">
          <thead>
            <tr>
              <th scope="col" className="w-[44%]">
                Issue
              </th>
              <th scope="col">Category</th>
              <th scope="col">Status</th>
              <th scope="col" className="w-[150px]">
                Support
              </th>
              <th scope="col" className="text-right">
                Reported
              </th>
            </tr>
          </thead>
          <tbody>
            {issues.map((issue) => (
              <tr key={issue.id} className="group">
                <td>
                  <span className="mono block text-[12px] text-ink-3">
                    {issueRef(issue.id)}
                  </span>
                  <Link
                    href={`/issues/${issue.id}`}
                    className="mt-0.5 block font-semibold leading-snug text-ink underline-offset-4 group-hover:underline"
                  >
                    {issue.title}
                  </Link>
                  {place(issue, showState) && (
                    <span className="mt-1 flex items-center gap-1 text-[13px] text-ink-2">
                      <MapPin
                        size={12}
                        className="shrink-0 text-ink-3"
                        aria-hidden="true"
                      />
                      <span className="truncate">
                        {place(issue, showState)}
                      </span>
                    </span>
                  )}
                </td>
                <td>
                  <span className="flex items-center gap-2 whitespace-nowrap text-[13.5px] text-ink-2">
                    <CategoryIcon
                      category={issue.category}
                      size={15}
                      className="text-ink-3"
                    />
                    {issue.category?.name ?? 'Other'}
                  </span>
                </td>
                <td>
                  <StatusBadge status={issue.status} />
                </td>
                <td>
                  <SupportMeter
                    count={issue.report_count}
                    threshold={issue.threshold ?? 50}
                  />
                </td>
                <td className="text-right">
                  <time
                    dateTime={issue.created_at}
                    className="mono whitespace-nowrap text-[12.5px] text-ink-2"
                  >
                    {formatDate(issue.created_at)}
                  </time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )
}
