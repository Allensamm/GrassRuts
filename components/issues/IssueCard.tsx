import Link from '@/components/ui/Link'
import { EyeOff, MapPin } from 'lucide-react'
import { StatusBadge } from '@/components/ui/Badge'
import CategoryIcon from '@/components/ui/CategoryIcon'
import SupportMeter from '@/components/ui/SupportMeter'
import { formatDate, issueRef } from '@/lib/utils'
import type { IssueListItem } from '@/types'

interface IssueCardProps {
  issue: IssueListItem
  /** Shown above the status, e.g. for the reporter's own held reports. */
  notice?: string | null
}

export default function IssueCard({ issue, notice }: IssueCardProps) {
  const place = [issue.community, issue.lga?.name].filter(Boolean).join(', ')
  return (
    <Link
      href={`/issues/${issue.id}`}
      className="panel card-link group flex h-full flex-col p-5"
    >
      <div className="flex items-center justify-between gap-3 text-[12px] text-ink-3">
        <span className="mono">{issueRef(issue.id)}</span>
        <time dateTime={issue.created_at}>{formatDate(issue.created_at)}</time>
      </div>
      <h3 className="mt-2 text-[16px] leading-snug underline-offset-4 group-hover:underline">
        {issue.title}
      </h3>
      <p className="mt-2 flex items-center gap-1.5 text-[13.5px] text-ink-2">
        <CategoryIcon
          category={issue.category}
          size={14}
          className="text-ink-3"
        />
        {issue.category?.name ?? 'Other'}
      </p>
      {place && (
        <p className="mt-1 flex items-center gap-1.5 text-[13.5px] text-ink-2">
          <MapPin size={14} className="shrink-0 text-ink-3" aria-hidden="true" />
          <span className="truncate">{place}</span>
        </p>
      )}
      <div className="min-h-4 flex-1" aria-hidden="true" />
      {notice && (
        <p className="mb-3 flex items-center gap-1.5 text-[13px] font-medium text-[var(--st-high-fg)]">
          <EyeOff size={14} className="shrink-0" aria-hidden="true" />
          {notice}
        </p>
      )}
      <div className="flex items-center gap-3 border-t border-line pt-4">
        <StatusBadge status={issue.status} />
        <SupportMeter
          count={issue.report_count}
          threshold={issue.threshold}
          className="flex-1"
        />
      </div>
    </Link>
  )
}
