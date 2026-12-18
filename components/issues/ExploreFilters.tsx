'use client'

import Link from '@/components/ui/Link'
import { useRouter, useSearchParams } from 'next/navigation'
import { CATEGORIES, STATUSES } from '@/lib/categories'
import CategoryIcon from '@/components/ui/CategoryIcon'
import { cn } from '@/lib/utils'

interface Props {
  states: { id: number; name: string }[]
  activeCategory?: string
  activeStatus?: string
  activeState?: string
  idPrefix?: string
}

const STATUS_DOT: Record<string, string> = {
  pending: 'var(--st-pending-dot)',
  high_priority: 'var(--st-high-dot)',
  in_review: 'var(--st-review-dot)',
  resolved: 'var(--st-resolved-dot)',
  verified: 'var(--st-verified-dot)',
}

function FilterLink({
  href,
  active,
  children,
}: {
  href: string
  active: boolean
  children: React.ReactNode
}) {
  return (
    <Link
      href={href}
      scroll={false}
      aria-current={active ? 'true' : undefined}
      className={cn(
        'flex min-h-9 items-center gap-2.5 rounded-[4px] px-2.5 py-1.5 text-[14.5px] transition-colors',
        active
          ? 'bg-brand-tint font-semibold text-brand-ink'
          : 'text-ink-2 hover:bg-canvas hover:text-ink',
      )}
    >
      <span
        className={cn(
          'grid h-4 w-4 shrink-0 place-items-center rounded-full border',
          active ? 'border-brand' : 'border-line-strong bg-white',
        )}
        aria-hidden="true"
      >
        {active && <span className="h-2 w-2 rounded-full bg-brand" />}
      </span>
      {children}
    </Link>
  )
}

export default function ExploreFilters({
  states,
  activeCategory,
  activeStatus,
  activeState,
  idPrefix = 'filters',
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const href = (key: string, value?: string) => {
    const params = new URLSearchParams(searchParams.toString())
    if (value) params.set(key, value)
    else params.delete(key)
    params.delete('page')
    const qs = params.toString()
    return `/explore${qs ? `?${qs}` : ''}`
  }

  const hasFilters = !!(activeCategory || activeStatus || activeState)

  return (
    <div className="space-y-7">
      <div className="flex items-center justify-between">
        <h2 className="text-[15px]">Filter reports</h2>
        {hasFilters && (
          <Link
            href={(() => {
              const q = searchParams.get('q')
              const view = searchParams.get('view')
              const p = new URLSearchParams()
              if (q) p.set('q', q)
              if (view) p.set('view', view)
              const qs = p.toString()
              return `/explore${qs ? `?${qs}` : ''}`
            })()}
            className="prose-link text-sm"
            scroll={false}
          >
            Clear all
          </Link>
        )}
      </div>

      <fieldset>
        <legend className="eyebrow mb-2">Status</legend>
        <div className="space-y-0.5">
          <FilterLink href={href('status')} active={!activeStatus}>
            All statuses
          </FilterLink>
          {STATUSES.map((s) => (
            <FilterLink
              key={s.value}
              href={href('status', s.value)}
              active={activeStatus === s.value}
            >
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                aria-hidden="true"
                style={{ background: STATUS_DOT[s.value] }}
              />
              {s.label}
            </FilterLink>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend className="eyebrow mb-2">Category</legend>
        <div className="space-y-0.5">
          <FilterLink href={href('category')} active={!activeCategory}>
            All categories
          </FilterLink>
          {CATEGORIES.map((c) => (
            <FilterLink
              key={c.slug}
              href={href('category', c.slug)}
              active={activeCategory === c.slug}
            >
              <CategoryIcon slug={c.slug} size={15} className="text-ink-3" />
              {c.name}
            </FilterLink>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor={`${idPrefix}-state`} className="eyebrow">
          State
        </label>
        <select
          id={`${idPrefix}-state`}
          value={activeState ?? ''}
          onChange={(e) =>
            router.push(href('state', e.target.value || undefined), {
              scroll: false,
            })
          }
          className="select"
        >
          <option value="">All states</option>
          {states.map((s) => (
            <option key={s.id} value={String(s.id)}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  )
}
