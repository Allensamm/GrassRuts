'use client'

import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { afterLoad, isLiteMode } from '@/lib/client/after-load'
import SupportMeter from '@/components/ui/SupportMeter'

interface Props {
  issueId: string
  initialCount: number
  threshold: number
  initialStatus: string
  children?: ReactNode
}

export default function RealtimeReportCount({
  issueId,
  initialCount,
  threshold,
  initialStatus,
  children,
}: Props) {
  const [count, setCount] = useState(initialCount)
  const [status, setStatus] = useState(initialStatus)

  // Live updates are an extra: the server already rendered the current count.
  // The realtime library and its connection start only after the page has
  // loaded, and never in data saver mode.
  useEffect(() => {
    if (isLiteMode()) return
    let cancelled = false
    let stop: (() => void) | undefined

    const cancelWait = afterLoad(() => {
      import('@/lib/supabase/client')
        .then(({ createClient }) => {
          if (cancelled) return
          const supabase = createClient()
          const channel = supabase
            .channel(`issue-${issueId}`)
            .on(
              'postgres_changes',
              {
                event: 'UPDATE',
                schema: 'public',
                table: 'issues',
                filter: `id=eq.${issueId}`,
              },
              (payload) => {
                if (payload.new.report_count !== undefined)
                  setCount(payload.new.report_count as number)
                if (payload.new.status !== undefined)
                  setStatus(payload.new.status as string)
              },
            )
            .subscribe()
          stop = () => void supabase.removeChannel(channel)
        })
        .catch(() => {
          // The server-rendered count stays.
        })
    })

    return () => {
      cancelled = true
      cancelWait()
      stop?.()
    }
  }, [issueId])

  const remaining = Math.max(threshold - count, 0)

  return (
    <section className="panel" aria-labelledby="support-heading">
      <div className="panel-body">
        <h2 id="support-heading" className="eyebrow">
          Community support
        </h2>
        <p className="mt-2 flex items-baseline gap-2" aria-live="polite">
          <span className="text-[34px] font-semibold leading-none tabular text-ink">
            {count}
          </span>
          <span className="text-[15px] text-ink-2">
            of {threshold} residents
          </span>
        </p>
        <SupportMeter
          count={count}
          threshold={threshold}
          size="lg"
          showCount={false}
          className="mt-4"
        />
        <p className="mt-3 text-[14px] leading-relaxed text-ink-2">
          {status === 'high_priority'
            ? 'The threshold has been reached. This issue is flagged high priority and visible to the responsible agency.'
            : remaining > 0 && status === 'pending'
              ? `${remaining} more resident report${remaining === 1 ? '' : 's'} needed to flag this issue high priority.`
              : status === 'in_review'
                ? 'An agency is reviewing this issue. Watch the timeline for updates.'
                : status === 'resolved'
                  ? 'The agency says this is fixed. Reporters are now confirming.'
                  : status === 'verified'
                    ? 'Residents have confirmed this issue is fixed.'
                    : 'Support from residents in the same LGA builds visibility.'}
        </p>
        {children && <div className="mt-5">{children}</div>}
      </div>
    </section>
  )
}
