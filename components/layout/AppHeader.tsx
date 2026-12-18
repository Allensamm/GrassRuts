'use client'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'
import { Bell, Search } from 'lucide-react'
import { Brand } from './Brand'

interface Props {
  profile: {
    id: string
    full_name: string
    lga?: { name: string; state?: { name: string } | null } | null
  }
  unreadNotifications: number
}

export default function AppHeader({ profile, unreadNotifications }: Props) {
  const pathname = usePathname()
  const initials = profile.full_name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
  const searchesDashboard = pathname === '/dashboard'
  return (
    <header className="app-header">
      <div className="md:hidden">
        <Brand />
      </div>
      <form
        action={searchesDashboard ? '/dashboard' : '/explore'}
        role="search"
        className="relative order-last w-full md:order-none md:max-w-md md:flex-1"
      >
        <Search
          size={17}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3"
          aria-hidden="true"
        />
        <input
          type="search"
          name="q"
          aria-label={
            searchesDashboard
              ? 'Search reports in your area'
              : 'Search all public reports'
          }
          placeholder={
            searchesDashboard
              ? 'Search reports in your area'
              : 'Search all public reports'
          }
          maxLength={100}
          className="input min-h-10 bg-canvas pl-10 text-[15px]"
        />
      </form>
      <div className="flex items-center gap-2">
        <Link
          href="/notifications"
          className="relative grid h-10 w-10 place-items-center rounded-[6px] border border-line text-ink-2 hover:border-line-strong hover:text-ink"
          aria-label={
            unreadNotifications
              ? `Updates, ${unreadNotifications} unread`
              : 'Updates'
          }
        >
          <Bell size={18} strokeWidth={1.75} aria-hidden="true" />
          {unreadNotifications > 0 && (
            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--st-high-dot)] px-1 text-[10px] font-semibold leading-none text-white">
              {unreadNotifications > 9 ? '9+' : unreadNotifications}
            </span>
          )}
        </Link>
        <Link
          href="/profile"
          className="flex items-center gap-2.5 rounded-[6px] py-1 pr-1 pl-1 hover:bg-canvas md:pr-3"
          aria-label={`Account for ${profile.full_name}`}
        >
          <span className="grid h-8 w-8 place-items-center rounded-[6px] bg-brand-tint text-[13px] font-semibold text-brand-ink">
            {initials}
          </span>
          <span className="hidden text-left leading-tight md:block">
            <span className="block text-[14px] font-semibold text-ink">
              {profile.full_name}
            </span>
            <span className="block text-[12px] text-ink-3">
              {profile.lga?.name ?? 'Account'}
            </span>
          </span>
        </Link>
      </div>
    </header>
  )
}
