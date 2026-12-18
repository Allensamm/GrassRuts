'use client'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'
import {
  Bell,
  LayoutDashboard,
  ListChecks,
  PlusSquare,
  UserRound,
} from 'lucide-react'
export default function BottomNav() {
  const path = usePathname()
  return (
    <nav className="bottom-nav" aria-label="Mobile navigation">
      {[
        { href: '/dashboard', label: 'Overview', Icon: LayoutDashboard },
        { href: '/explore', label: 'Reports', Icon: ListChecks },
        { href: '/report', label: 'Report', Icon: PlusSquare },
        { href: '/notifications', label: 'Updates', Icon: Bell },
        { href: '/profile', label: 'Account', Icon: UserRound },
      ].map(({ href, label, Icon }) => (
        <Link
          key={href}
          href={href}
          aria-current={path === href ? 'page' : undefined}
        >
          <Icon size={21} strokeWidth={1.75} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  )
}
