'use client'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'
import {
  Building2,
  History,
  LayoutDashboard,
  ListChecks,
  Tags,
  Users,
} from 'lucide-react'

export const ADMIN_LINKS = [
  { href: '/admin', label: 'Overview', Icon: LayoutDashboard },
  { href: '/admin/issues', label: 'Issues', Icon: ListChecks },
  { href: '/admin/agencies', label: 'Agencies', Icon: Building2 },
  { href: '/admin/residents', label: 'Residents', Icon: Users },
  { href: '/admin/categories', label: 'Categories', Icon: Tags },
  { href: '/admin/activity', label: 'Activity log', Icon: History },
]

export default function AdminNav({ compact = false }: { compact?: boolean }) {
  const pathname = usePathname()
  const isActive = (href: string) =>
    href === '/admin'
      ? pathname === '/admin'
      : pathname === href || pathname.startsWith(`${href}/`)

  if (compact)
    return (
      <nav
        aria-label="Admin"
        className="scrollbar-hide flex gap-1 overflow-x-auto border-b border-line bg-white px-4 lg:hidden"
      >
        {ADMIN_LINKS.map(({ href, label }) => (
          <Link
            key={href}
            href={href}
            aria-current={isActive(href) ? 'page' : undefined}
            className="nav-link shrink-0 whitespace-nowrap"
          >
            {label}
          </Link>
        ))}
      </nav>
    )

  return (
    <nav aria-label="Admin" className="pl-3">
      {ADMIN_LINKS.map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          className="side-link"
          aria-current={isActive(href) ? 'page' : undefined}
        >
          <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  )
}
