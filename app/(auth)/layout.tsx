import Link from '@/components/ui/Link'
import { Bell, Building2, Lock, MapPin } from 'lucide-react'
import PublicHeader from '@/components/layout/PublicHeader'
import PublicFooter from '@/components/layout/PublicFooter'

const REASONS = [
  {
    Icon: MapPin,
    title: 'Your reports count for your LGA',
    text: 'Each account is linked to one Local Government Area, so support counts reflect real residents.',
  },
  {
    Icon: Lock,
    title: 'Your details stay private',
    text: 'Issues are public. Your name, email and account details are never shown on them.',
  },
  {
    Icon: Bell,
    title: 'You hear what happens next',
    text: 'Get notified when an issue you reported is escalated, answered by an agency, or marked fixed.',
  },
]

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <PublicHeader />
      <main id="main-content" className="auth-shell">
        <div className="site-container auth-grid">
          <section>{children}</section>
          <aside className="auth-aside pt-2" aria-labelledby="why-account">
            <h2 id="why-account" className="text-[18px]">
              Why you need an account
            </h2>
            <ul className="mt-5 space-y-5">
              {REASONS.map(({ Icon, title, text }) => (
                <li key={title} className="flex gap-3.5">
                  <span className="icon-tile h-9 w-9">
                    <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-semibold text-ink">{title}</p>
                    <p className="mt-0.5 text-[14.5px] leading-relaxed text-ink-2">
                      {text}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <div className="callout callout-neutral mt-7 text-[14.5px]">
              You don’t need an account to browse.{' '}
              <Link href="/explore" className="prose-link font-semibold">
                See public reports
              </Link>
            </div>
            <p className="mt-5 flex items-start gap-2 text-[13.5px] text-ink-3">
              <Building2
                size={15}
                className="mt-0.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                Agency staff sign in separately through the{' '}
                <Link href="/government" className="prose-link">
                  agency portal
                </Link>
                .
              </span>
            </p>
          </aside>
        </div>
      </main>
      <PublicFooter />
    </>
  )
}
