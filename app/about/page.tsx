import Link from '@/components/ui/Link'
import { ArrowRight, Eye, MapPin, Sprout, Users } from 'lucide-react'
import PublicHeader from '@/components/layout/PublicHeader'
import PublicFooter from '@/components/layout/PublicFooter'
import PageIntro from '@/components/ui/PageIntro'

export const metadata = { title: 'About — Grassruts' }

const PRINCIPLES = [
  {
    Icon: Users,
    title: 'People at the centre',
    text: 'Reporting should be understandable, accessible and useful to the people affected, on any phone and any connection.',
  },
  {
    Icon: MapPin,
    title: 'Local knowledge matters',
    text: 'Residents bring the context that a national headline or a distant dashboard can miss.',
  },
  {
    Icon: Eye,
    title: 'Progress should be visible',
    text: 'A report, an official response and a community-verified fix are different milestones. We show the difference.',
  },
  {
    Icon: Sprout,
    title: 'Participation adds up',
    text: 'Community support helps highlight an issue. It does not replace emergency services or guarantee government action.',
  },
]

export default function About() {
  return (
    <>
      <PublicHeader />
      <main id="main-content" className="flex-1">
        <div className="page-header">
          <div className="site-container pt-7 pb-10">
            <nav aria-label="Breadcrumb" className="breadcrumb">
              <Link href="/">Home</Link>
              <span aria-hidden="true">/</span>
              <span aria-current="page">About</span>
            </nav>
            <PageIntro
              title="About Grassruts"
              description="Grassruts helps Nigerian communities turn everyday problems with public services into a shared, visible record, and keeps track of what happens next."
            />
          </div>
        </div>

        <section className="site-container section-space">
          <div className="grid gap-10 md:grid-cols-[1fr_1.3fr]">
            <div>
              <p className="eyebrow">Why it exists</p>
              <h2 className="mt-3 text-[clamp(24px,2.4vw,30px)]">
                One complaint is easy to overlook. A documented, shared record
                is not.
              </h2>
            </div>
            <div className="space-y-5 text-[17px] leading-relaxed text-ink-2">
              <p>
                A broken road or an unreliable water supply affects more than a
                single household. But the people living with the problem often
                have no shared place to document it, and no way to see whether
                anyone responsible has acted.
              </p>
              <p>
                Grassruts brings those experiences together. Residents report
                issues in their own LGA and back reports from their neighbours.
                Agencies can respond on the public record, and the people
                affected confirm whether a problem has actually been fixed.
              </p>
              <Link href="/#how-it-works" className="text-link">
                See how an issue moves <ArrowRight size={16} aria-hidden="true" />
              </Link>
            </div>
          </div>
        </section>

        <section className="border-y border-line bg-canvas">
          <div className="site-container section-space">
            <p className="eyebrow">What guides us</p>
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {PRINCIPLES.map(({ Icon, title, text }) => (
                <div key={title} className="panel p-6">
                  <span className="icon-tile">
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-[18px]">{title}</h3>
                  <p className="mt-2 leading-relaxed text-ink-2">{text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="site-container section-space">
          <div className="grid gap-10 md:grid-cols-[1fr_1.3fr]">
            <div>
              <p className="eyebrow">Who runs it</p>
              <h2 className="mt-3 text-[clamp(24px,2.4vw,30px)]">
                Independent and non-partisan
              </h2>
            </div>
            <div className="space-y-5 text-[17px] leading-relaxed text-ink-2">
              <p>
                Grassruts is built and operated by join2getherwork. It is not
                run by, funded by or affiliated with any government, agency or
                political party. It is free for residents to use.
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <Link href="/contact" className="button button-primary">
                  Contact us
                </Link>
                <Link href="/privacy" className="button button-secondary">
                  How we handle data
                </Link>
              </div>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  )
}
