import { cn } from '@/lib/utils'

const LABELS: Record<string, string> = {
  pending: 'Reported',
  high_priority: 'High priority',
  in_review: 'Under review',
  resolved: 'Awaiting verification',
  verified: 'Community verified',
}

type Variant =
  | 'default'
  | 'pending'
  | 'high_priority'
  | 'in_review'
  | 'resolved'
  | 'verified'
  | 'success'
  | 'error'
  | 'warning'

const VARIANT_STATUS: Partial<Record<Variant, string>> = {
  success: 'verified',
  error: 'high_priority',
  warning: 'resolved',
}

interface BadgeProps {
  variant?: Variant
  children?: React.ReactNode
  className?: string
  plain?: boolean
}

export function Badge({
  variant = 'default',
  children,
  className,
  plain,
}: BadgeProps) {
  const status = VARIANT_STATUS[variant] ?? variant
  return (
    <span
      data-status={status}
      className={cn('tag', plain && 'tag-plain', className)}
    >
      {children ?? LABELS[variant] ?? variant}
    </span>
  )
}

export function StatusBadge({
  status,
  className,
}: {
  status: string
  className?: string
}) {
  return (
    <span data-status={status} className={cn('tag', className)}>
      {LABELS[status] ?? status}
    </span>
  )
}

export function statusLabel(status: string) {
  return LABELS[status] ?? status
}
