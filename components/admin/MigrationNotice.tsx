import { DatabaseZap } from 'lucide-react'

const NOTICES = {
  agencies: {
    file: '013_agency_coverage_and_admin.sql',
    needs: 'Agencies, coverage, assignment and the activity log need',
    after: 'Existing agency accounts keep their current access.',
  },
  review: {
    file: '014_report_review_queue.sql',
    needs: 'The review queue for reports with doubtful locations needs',
    after:
      'Until then, reports that moderation would hold are refused instead.',
  },
} as const

export default function MigrationNotice({
  feature = 'agencies',
}: {
  feature?: keyof typeof NOTICES
}) {
  const notice = NOTICES[feature]
  return (
    <div className="callout callout-warning mb-6" role="status">
      <p className="flex items-center gap-2 font-semibold text-ink">
        <DatabaseZap size={16} aria-hidden="true" /> Database update needed
      </p>
      <p className="mt-1 text-[14.5px] text-ink-2">
        {notice.needs}{' '}
        <code className="mono text-[13px]">
          supabase/migrations/{notice.file}
        </code>
        . Apply it in the Supabase SQL editor (development project first), then
        reload this page. {notice.after}
      </p>
    </div>
  )
}
