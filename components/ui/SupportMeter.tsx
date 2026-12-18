import { cn, supportLevel } from '@/lib/utils'

export default function SupportMeter({
  count,
  threshold,
  size = 'sm',
  showCount = true,
  className,
}: {
  count: number
  threshold: number
  size?: 'sm' | 'lg'
  showCount?: boolean
  className?: string
}) {
  const safeThreshold = threshold > 0 ? threshold : 50
  const pct = Math.min((count / safeThreshold) * 100, 100)
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div
        className={cn('meter flex-1 min-w-[56px]', size === 'lg' && 'meter-lg')}
        data-level={supportLevel(count, safeThreshold)}
        role="meter"
        aria-valuemin={0}
        aria-valuemax={safeThreshold}
        aria-valuenow={count}
        aria-label={`${count} of ${safeThreshold} resident reports`}
      >
        <span style={{ width: `${Math.max(pct, count > 0 ? 3 : 0)}%` }} />
      </div>
      {showCount && (
        <span className="mono shrink-0 text-[12.5px] text-ink-2 tabular">
          {count}
          <span className="text-ink-3">/{safeThreshold}</span>
        </span>
      )}
    </div>
  )
}
