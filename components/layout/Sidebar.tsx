'use client'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'
import {
  Bell,
  FileText,
  LayoutDashboard,
  ListChecks,
  MapPin,
  Plus,
  UserRound,
} from 'lucide-react'
import { Brand } from './Brand'

interface Props {
  profile: {
    id: string
    full_name: string
    is_diaspora?: boolean
    lga?: { name: string; state?: { name: string } | null } | null
  }
  unreadNotifications: number
}

export const APP_LINKS = [
  { href: '/dashboard', label: 'Overview', Icon: LayoutDashboard },
  { href: '/explore', label: 'Public reports', Icon: ListChecks },
  { href: '/my-reports', label: 'My reports', Icon: FileText },
  { href: '/notifications', label: 'Updates', Icon: Bell },
  { href: '/profile', label: 'Account', Icon: UserRound },
]

export default function Sidebar({ profile, unreadNotifications }: Props) {
  const pathname = usePathname()
  return (
    <aside className="app-sidebar" aria-label="Account navigation">
      <div className="flex h-16 shrink-0 items-center border-b border-line px-6">
        <Brand />
      </div>
      <div className="flex flex-1 flex-col px-4 py-5">
        <div className="rounded-[6px] border border-line bg-canvas px-3.5 py-3">
          <p className="eyebrow">
            {profile.is_diaspora ? 'Diaspora account' : 'Your LGA'}
          </p>
          <p className="mt-1.5 flex items-center gap-1.5 font-semibold text-ink">
            <MapPin size={15} className="shrink-0 text-brand" aria-hidden="true" />
            <span className="truncate">
              {profile.lga?.name || 'Not set'}
            </span>
          </p>
          {profile.lga?.state?.name && (
            <p className="mt-0.5 pl-[21px] text-[13px] text-ink-2">
              {profile.lga.state.name}
            </p>
          )}
        </div>

        {!profile.is_diaspora && (
          <Link
            href="/report"
            className="button button-primary button-block mt-4"
          >
            <Plus size={17} aria-hidden="true" />
            Report an issue
          </Link>
        )}

        <nav aria-label="Main" className="mt-6 pl-3">
          {APP_LINKS.map(({ href, label, Icon }) => {
            const active = pathname === href || pathname.startsWith(`${href}/`)
            return (
              <Link
                key={href}
                href={href}
                className="side-link"
                aria-current={active ? 'page' : undefined}
              >
                <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                {label}
                {href === '/notifications' && unreadNotifications > 0 && (
                  <span className="mono ml-auto rounded-[4px] bg-ink px-1.5 py-0.5 text-[11.5px] font-medium text-white">
                    {unreadNotifications > 99 ? '99+' : unreadNotifications}
                    <span className="sr-only"> unread</span>
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        <div className="mt-auto border-t border-line pt-5 text-[13px] text-ink-3">
          <p className="leading-relaxed">
            Grassruts is not an emergency service. In an emergency, call{' '}
            <strong className="text-ink">112</strong>.
          </p>
          <p className="mt-3 flex flex-wrap gap-x-3 gap-y-1">
            <Link href="/about" className="hover:text-ink hover:underline">
              About
            </Link>
            <Link href="/contact" className="hover:text-ink hover:underline">
              Help
            </Link>
            <Link href="/privacy" className="hover:text-ink hover:underline">
              Privacy
            </Link>
          </p>
        </div>
      </div>
    </aside>
  )
}
