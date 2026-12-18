import { DatabaseZap } from 'lucide-react'

export default function MigrationNotice() {
  return (
    <div className="callout callout-warning mb-6" role="status">
      <p className="flex items-center gap-2 font-semibold text-ink">
        <DatabaseZap size={16} aria-hidden="true" /> Database update needed
      </p>
      <p className="mt-1 text-[14.5px] text-ink-2">
        Agencies, coverage, assignment and the activity log need{' '}
        <code className="mono text-[13px]">
          supabase/migrations/013_agency_coverage_and_admin.sql
        </code>
        . Apply it in the Supabase SQL editor (development project first), then
        reload this page. Existing agency accounts keep their current access.
      </p>
    </div>
  )
}
