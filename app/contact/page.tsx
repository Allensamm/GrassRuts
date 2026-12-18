import Link from '@/components/ui/Link'
import { Building2, Mail, ShieldCheck, Users } from 'lucide-react'
import PublicHeader from '@/components/layout/PublicHeader'
import PublicFooter from '@/components/layout/PublicFooter'
import PageIntro from '@/components/ui/PageIntro'

export const metadata = { title: 'Contact — Grassruts' }

const CHANNELS = [
  {
    Icon: Mail,
    title: 'Help and feedback',
    text: 'Questions about using Grassruts, a bug you found, or an idea to make reporting easier.',
    email: 'hello@grassruts.com',
  },
  {
    Icon: ShieldCheck,
    title: 'Privacy and your account',
    text: 'Ask about your data, request account deletion, change your LGA, or raise a privacy concern.',
    email: 'privacy@grassruts.com',
  },
  {
    Icon: Building2,
    title: 'Public agencies',
    text: 'Request an official account so your team can respond to issues in your jurisdiction.',
    email: 'gov@grassrut.com',
  },
  {
    Icon: Users,
    title: 'Partnerships and media',
    text: 'Work with us, request information for a story, or tell us about your community’s work.',
    email: 'press@grassruts.com',
  },
]

export default function Contact() {
  return (
    <>
      <PublicHeader />
      <main id="main-content" className="flex-1">
        <div className="page-header">
          <div className="site-container pt-7 pb-10">
            <nav aria-label="Breadcrumb" className="breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">Contact</span>
            </nav>
            <PageIntro
              title="Contact us"
              description="Choose the team that fits your question. We read every message. To report a problem in your area, use the report form instead so it becomes part of the public record."
            />
          </div>
        </div>
        <div className="site-container section-space">
          <div className="grid gap-3 md:grid-cols-2">
            {CHANNELS.map(({ Icon, title, text, email }) => (
              <section key={email} className="panel flex flex-col p-6">
                <span className="icon-tile">
                  <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                </span>
                <h2 className="mt-4 text-[18px]">{title}</h2>
                <p className="mt-2 flex-1 leading-relaxed text-ink-2">{text}</p>
                <a
                  href={`mailto:${email}`}
                  className="text-link mt-4 break-all"
                >
                  {email}
                </a>
              </section>
            ))}
          </div>
          <div className="callout callout-warning mt-8">
            <strong>In an emergency, call 112.</strong> Grassruts is not an
            emergency service and messages are not monitored around the clock.
            For a local infrastructure problem,{' '}
            <Link href="/report" className="prose-link font-semibold">
              report an issue
            </Link>
            .
          </div>
        </div>
      </main>
      <PublicFooter />
    </>
  )
}
