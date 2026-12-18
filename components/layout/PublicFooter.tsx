import Link from '@/components/ui/Link'
import { Brand } from './Brand'
import DataSaverToggle from './DataSaverToggle'

const COLUMNS = [
  {
    title: 'Use Grassruts',
    links: [
      { href: '/report', label: 'Report an issue' },
      { href: '/explore', label: 'Browse public reports' },
      { href: '/#how-it-works', label: 'How an issue moves' },
      { href: '/signup', label: 'Create an account' },
    ],
  },
  {
    title: 'Organisation',
    links: [
      { href: '/about', label: 'About Grassruts' },
      { href: '/contact', label: 'Contact us' },
      { href: '/government', label: 'Agency sign in' },
    ],
  },
  {
    title: 'Policies',
    links: [
      { href: '/privacy', label: 'Privacy policy' },
      { href: '/terms', label: 'Terms of use' },
    ],
  },
]

export default function PublicFooter() {
  return (
    <footer className="public-footer">
      <div className="site-container">
        <div className="grid gap-10 md:grid-cols-[1.4fr_repeat(3,1fr)]">
          <div>
            <Brand />
            <p className="mt-4 max-w-xs leading-6">
              An independent public record of community issues, official
              responses and resident-verified fixes across Nigeria.
            </p>
          </div>
          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h2>{col.title}</h2>
              <ul className="space-y-2.5">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href}>{l.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-10 flex flex-col gap-3 border-t border-line pt-6 text-[13px] text-ink-3 md:flex-row md:items-center md:justify-between">
          <p>
            © {new Date().getFullYear()} Grassruts, a join2getherwork product.
            Not affiliated with any government agency or political party.
          </p>
          <div className="flex flex-col gap-2 md:items-end">
            <p>
              Grassruts is not an emergency service. In an emergency, call 112.
            </p>
            <DataSaverToggle />
          </div>
        </div>
      </div>
    </footer>
  )
}
