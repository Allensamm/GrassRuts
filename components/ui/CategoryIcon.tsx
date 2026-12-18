import {
  Construction,
  Droplets,
  GraduationCap,
  HeartPulse,
  Leaf,
  ShieldAlert,
  Shapes,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { resolveCategorySlug, type CategorySlug } from '@/lib/categories'
import { cn } from '@/lib/utils'

const ICONS: Record<CategorySlug, LucideIcon> = {
  infrastructure: Construction,
  water: Droplets,
  electricity: Zap,
  public_health: HeartPulse,
  security: ShieldAlert,
  education: GraduationCap,
  environment: Leaf,
  other: Shapes,
}

interface Props {
  category?: {
    slug?: string | null
    icon?: string | null
    name?: string | null
  } | null
  slug?: string | null
  size?: number
  className?: string
  /** Render inside a tinted square tile */
  tile?: boolean
}

export default function CategoryIcon({
  category,
  slug,
  size = 16,
  className,
  tile = false,
}: Props) {
  const key = resolveCategorySlug(category ?? { slug })
  const Icon = ICONS[key]
  if (tile) {
    return (
      <span className={cn('icon-tile', className)} aria-hidden="true">
        <Icon size={size} strokeWidth={1.75} />
      </span>
    )
  }
  return (
    <Icon
      size={size}
      strokeWidth={1.75}
      className={cn('shrink-0', className)}
      aria-hidden="true"
    />
  )
}
