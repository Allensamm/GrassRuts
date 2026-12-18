'use client'
import Link from '@/components/ui/Link'
import { usePathname } from 'next/navigation'

const LINKS = [
  { href: '/explore', label: 'Browse reports' },
  { href: '/#how-it-works', label: 'How it works' },
  { href: '/about', label: 'About' },
  { href: '/government', label: 'For agencies' },
]

export default function PublicNav({ className }: { className?: string }) {
  const pathname = usePathname()
  return (
    <nav aria-label="Main navigation" className={className}>
      {LINKS.map(({ href, label }) => {
        const active =
          !href.includes('#') &&
          (pathname === href || pathname.startsWith(`${href}/`) ||
            (href === '/explore' && pathname.startsWith('/issues/')))
        return (
          <Link
            key={href}
            href={href}
            className="nav-link shrink-0"
            aria-current={active ? 'page' : undefined}
          >
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
