import Link from '@/components/ui/Link'
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Check,
  Landmark,
  Lock,
  MapPin,
  Scale,
} from 'lucide-react'
import PublicHeader from '@/components/layout/PublicHeader'
import PublicFooter from '@/components/layout/PublicFooter'
import { createPublicClient } from '@/lib/supabase/public'
import { StatusBadge } from '@/components/ui/Badge'
import CategoryIcon from '@/components/ui/CategoryIcon'
import SupportMeter from '@/components/ui/SupportMeter'
import { CATEGORIES, LIFECYCLE } from '@/lib/categories'
import { one } from '@/lib/relations'
import { formatDate, issueRef } from '@/lib/utils'
import { pinPosition, type MapPin as HeroPin } from '@/lib/nigeria-geo'
import HeroMap from '@/components/landing/HeroMap'

const STATUS_DOT: Record<string, string> = {
  pending: 'var(--st-pending-dot)',
  high_priority: 'var(--st-high-dot)',
  in_review: 'var(--st-review-dot)',
  resolved: 'var(--st-resolved-dot)',
  verified: 'var(--st-verified-dot)',
}

const PRINCIPLES = [
  {
    Icon: MapPin,
    title: 'Tied to real residents',
    text: 'Reports are locked to the LGA on your account, so support counts reflect people who live with the problem.',
  },
  {
    Icon: BadgeCheck,
    title: 'Residents confirm the fix',
    text: 'An agency can mark an issue resolved, but it is only verified when the people who reported it agree.',
  },
  {
    Icon: Lock,
    title: 'Private by default',
    text: 'Issues are public. Your name, email and account details are not shown on reports.',
  },
  {
    Icon: Scale,
    title: 'Independent and non-partisan',
    text: 'Grassruts is not run by any government, agency or political party, and is free for everyone to use.',
  },
]

// The home page is the same for everyone: it is built once, served from
// Vercel's network, and rebuilt in the background at most once a minute.
export const revalidate = 60

export default async function Home() {
  const supabase = createPublicClient()
  const countBy = (status?: string) => {
    let q = supabase.from('issues').select('id', { count: 'exact', head: true })
    if (status) q = q.eq('status', status)
    return q
  }
  const [
    { data: latest, error: latestError },
    { data: categoryRows },
    { data: states },
    { data: mapRows },
    total,
    high,
    review,
    awaiting,
    verified,
  ] = await Promise.all([
    supabase
      .from('issues')
      .select(
        'id, title, status, community, report_count, threshold, created_at, category:categories(slug, name, icon), lga:lgas(name, state:states(name))',
      )
      .order('created_at', { ascending: false })
      .limit(4),
    supabase.from('categories').select('slug, government_body'),
    supabase.from('states').select('id, name').order('name'),
    supabase
      .from('issues')
      .select(
        'id, title, status, report_count, threshold, lat, lng, lga:lgas(state:states(name))',
      )
      .order('report_count', { ascending: false })
      .limit(400),
    countBy(),
    countBy('high_priority'),
    countBy('in_review'),
    countBy('resolved'),
    countBy('verified'),
  ])

  const authority = new Map(
    (categoryRows ?? []).map((c) => [c.slug as string, c.government_body]),
  )
  const figure = (r: { count: number | null; error: unknown }) =>
    r.error ? null : (r.count ?? 0)

  const pins: HeroPin[] = (mapRows ?? []).flatMap((row) => {
    const stateName = one(one(row.lga)?.state)?.name ?? null
    const position = pinPosition(row.id, row.lat, row.lng, stateName)
    if (!position) return []
    // Four decimal places (about 11 m) is plenty for a national map and
    // keeps each pin's share of the page small.
    const round = (n: number) => Math.round(n * 1e4) / 1e4
    return [
      {
        id: row.id,
        ref: issueRef(row.id),
        title: row.title,
        status: row.status,
        support: round(
          Math.min(1, row.report_count / Math.max(1, row.threshold)),
        ),
        ...position,
        at: [round(position.at[0]), round(position.at[1])] as [number, number],
      },
    ]
  })
  const pinStates = new Set(
    (mapRows ?? [])
      .map((row) => one(one(row.lga)?.state)?.name)
      .filter(Boolean),
  ).size

  const KPIS = [
    { label: 'Issues on record', value: figure(total), dot: 'var(--ink)' },
    {
      label: 'High priority',
      value: figure(high),
      dot: STATUS_DOT.high_priority,
    },
    {
      label: 'Under agency review',
      value: figure(review),
      dot: STATUS_DOT.in_review,
    },
    {
      label: 'Awaiting verification',
      value: figure(awaiting),
      dot: STATUS_DOT.resolved,
    },
    {
      label: 'Verified fixed',
      value: figure(verified),
      dot: STATUS_DOT.verified,
    },
  ]

  return (
    <>
      <PublicHeader />
      <main id="main-content">
        {/* ── Hero ─────────────────────────────────────────────────── */}
        <section className="border-b border-line">
          <div className="site-container grid items-start gap-12 py-14 lg:grid-cols-[1.05fr_1fr] lg:gap-16 lg:py-20">
            <div>
              <p className="eyebrow">Public issue tracker · Nigeria</p>
              <h1 className="mt-5 text-[clamp(36px,4.6vw,54px)] leading-[1.08]">
                Report community problems.{' '}
                <span className="hero-mark">Track what happens next.</span>
              </h1>
              <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-2">
                Grassruts is an independent public record of local issues:
                roads, water, power, health and safety. Residents report and
                back issues in their LGA. Agencies respond in the open, and the
                people affected confirm when something is actually fixed.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/report" className="button button-primary">
                  Report an issue <ArrowRight size={18} aria-hidden="true" />
                </Link>
                <Link href="/explore" className="button button-secondary">
                  Browse public reports
                </Link>
              </div>
              <ul className="mt-8 grid gap-2.5 text-[15px] text-ink-2 sm:grid-cols-2">
                {[
                  'Free for every resident',
                  'Reports moderated before publishing',
                  'Account details never shown publicly',
                  'Fixes verified by the community',
                ].map((t) => (
                  <li key={t} className="flex items-start gap-2.5">
                    <Check
                      size={18}
                      className="mt-0.5 shrink-0 text-brand"
                      aria-hidden="true"
                    />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            {/* Live map */}
            <div className="panel overflow-hidden">
              <div className="panel-header">
                <h2 className="flex items-center gap-2">
                  <span className="live-dot" aria-hidden="true" />
                  Reports across Nigeria
                </h2>
                <Link href="/explore?view=map" className="text-link text-sm">
                  Open full map
                </Link>
              </div>
              <HeroMap pins={pins} />
              <p className="sr-only">
                A map of Nigeria showing {pins.length} public{' '}
                {pins.length === 1 ? 'report' : 'reports'} in {pinStates}{' '}
                {pinStates === 1 ? 'state' : 'states'}. Use the full map or the
                list of reports to browse them.
              </p>
              <div className="panel-footer flex flex-wrap items-center gap-x-4 gap-y-2 text-[12.5px] text-ink-2">
                {(
                  [
                    ['pending', 'Reported'],
                    ['high_priority', 'High priority'],
                    ['in_review', 'Under review'],
                    ['resolved', 'Awaiting verification'],
                    ['verified', 'Verified'],
                  ] as const
                ).map(([status, label]) => (
                  <span key={status} className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ background: STATUS_DOT[status] }}
                      aria-hidden="true"
                    />
                    {label}
                  </span>
                ))}
                <span className="ml-auto text-ink-3">
                  Bigger pins have more support
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Search ───────────────────────────────────────────────── */}
        <section className="border-b border-line bg-canvas">
          <form
            action="/explore"
            className="site-container grid items-end gap-3 py-8 md:grid-cols-[1fr_260px_auto]"
            role="search"
          >
            <div className="field">
              <label htmlFor="home-q" className="field-label">
                Search the public record
              </label>
              <input
                id="home-q"
                name="q"
                type="search"
                maxLength={100}
                className="input"
                placeholder="A road, community or issue, e.g. “borehole”"
              />
            </div>
            <div className="field">
              <label htmlFor="home-state" className="field-label">
                State
              </label>
              <select id="home-state" name="state" className="select">
                <option value="">All states</option>
                {(states ?? []).map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
            <button className="button button-primary">Search reports</button>
          </form>
        </section>

        {/* ── Figures and latest reports ───────────────────────────── */}
        <section className="site-container section-space">
          <div className="section-heading" data-reveal>
            <div>
              <p className="eyebrow">The record so far</p>
              <h2>Every issue, in public, with its current status</h2>
            </div>
            <Link href="/explore" className="text-link">
              Explore all reports <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <div className="grid items-start gap-6 lg:grid-cols-[0.9fr_1.1fr]">
            <dl className="grid grid-cols-2 gap-3" data-reveal-stagger>
              {KPIS.map((k) => (
                <div key={k.label} className="kpi">
                  <dt className="kpi-label">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ background: k.dot }}
                      aria-hidden="true"
                    />
                    {k.label}
                  </dt>
                  <dd
                    className="kpi-value"
                    data-count={k.value ?? undefined}
                  >
                    {k.value == null ? '—' : k.value.toLocaleString('en-NG')}
                  </dd>
                </div>
              ))}
              <div className="kpi">
                <dt className="kpi-label">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full bg-line-strong"
                    aria-hidden="true"
                  />
                  States with reports
                </dt>
                <dd className="kpi-value">
                  <span data-count={pinStates}>{pinStates}</span>
                  <span className="text-[15px] font-normal text-ink-3"> / 37</span>
                </dd>
              </div>
            </dl>

            <div className="panel overflow-hidden">
              <div className="panel-header">
                <h2 className="flex items-center gap-2">
                  <span
                    className="relative flex h-2 w-2"
                    aria-hidden="true"
                  >
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand opacity-50" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-brand" />
                  </span>
                  Latest public reports
                </h2>
                <Link href="/explore" className="text-link text-sm">
                  View all
                </Link>
              </div>
              {latestError ? (
                <p className="panel-body text-ink-2">
                  Reports are temporarily unavailable.{' '}
                  <Link href="/explore" className="prose-link">
                    Try the full list
                  </Link>
                  .
                </p>
              ) : latest?.length ? (
                <ul>
                  {latest.map((issue) => {
                    const category = one(issue.category)
                    const lga = one(issue.lga)
                    const state = one(lga?.state)
                    return (
                      <li
                        key={issue.id}
                        className="border-b border-line px-5 py-4 last:border-0"
                      >
                        <div className="flex items-center justify-between gap-3 text-[12.5px] text-ink-3">
                          <span className="mono">{issueRef(issue.id)}</span>
                          <time dateTime={issue.created_at}>
                            {formatDate(issue.created_at)}
                          </time>
                        </div>
                        <Link
                          href={`/issues/${issue.id}`}
                          className="mt-1 block font-semibold leading-snug text-ink underline-offset-4 hover:underline"
                        >
                          {issue.title}
                        </Link>
                        <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-[13.5px] text-ink-2">
                          <CategoryIcon
                            category={category}
                            size={14}
                            className="text-ink-3"
                          />
                          {category?.name ?? 'Other'}
                          {lga?.name && (
                            <>
                              <span className="text-line-strong">·</span>
                              {[issue.community, lga.name, state?.name]
                                .filter(Boolean)
                                .join(', ')}
                            </>
                          )}
                        </p>
                        <div className="mt-3 flex items-center gap-4">
                          <StatusBadge status={issue.status} />
                          <SupportMeter
                            count={issue.report_count}
                            threshold={issue.threshold}
                            className="flex-1"
                          />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <div className="panel-body text-center">
                  <p className="font-semibold">No public reports yet</p>
                  <p className="mt-1 text-sm text-ink-2">
                    The first report in your area starts the record.
                  </p>
                  <Link
                    href="/report"
                    className="button button-primary button-sm mt-4"
                  >
                    Make the first report
                  </Link>
                </div>
              )}
              <div className="panel-footer text-[12.5px] text-ink-3">
                Updated live from the public database. Support counts show
                residents backing each issue, out of the threshold of 50.
              </div>
            </div>
          </div>
        </section>

        {/* ── Lifecycle ────────────────────────────────────────────── */}
        <section
          id="how-it-works"
          className="scroll-mt-8 border-y border-line bg-canvas"
        >
          <div className="site-container section-space">
            <div className="section-heading" data-reveal>
              <div>
                <p className="eyebrow">How an issue moves</p>
                <h2>From a single report to a verified fix</h2>
                <p className="lede">
                  Each stage is recorded on the issue’s public timeline. A high
                  priority flag shows community support. It is not a guarantee
                  that an agency will act.
                </p>
              </div>
            </div>
            <ol className="grid gap-3 md:grid-cols-5" data-reveal-stagger>
              {LIFECYCLE.map((stage, i) => (
                <li
                  key={stage.status}
                  className="panel flex flex-col border-t-[3px] p-5"
                  style={{ borderTopColor: STATUS_DOT[stage.status] }}
                >
                  <span className="mono text-[12.5px] text-ink-3">
                    Stage {i + 1}
                  </span>
                  <StatusBadge status={stage.status} className="mt-3" />
                  <p className="mt-4 text-[15px] leading-relaxed text-ink-2">
                    {stage.text}
                  </p>
                  <p className="mt-auto pt-5 text-[13px] text-ink-3">
                    Who acts:{' '}
                    <span className="font-semibold text-ink">
                      {stage.actor}
                    </span>
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Categories ───────────────────────────────────────────── */}
        <section className="site-container section-space">
          <div className="section-heading" data-reveal>
            <div>
              <p className="eyebrow">What you can report</p>
              <h2>Shared problems with public services</h2>
              <p className="lede">
                Each category lists the authority usually responsible, so the
                right people can find the record.
              </p>
            </div>
          </div>
          <ul
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            data-reveal-stagger
          >
            {CATEGORIES.map((c) => (
              <li key={c.slug}>
                <Link
                  href={`/explore?category=${c.slug}`}
                  className="panel card-link flex h-full flex-col p-5"
                >
                  <CategoryIcon slug={c.slug} tile size={20} />
                  <span className="mt-4 font-semibold text-ink">{c.name}</span>
                  <span className="mt-1 text-[14px] leading-snug text-ink-2">
                    {c.description}
                  </span>
                  {authority.get(c.slug) && (
                    <span className="mt-4 flex items-start gap-2 border-t border-line pt-3 text-[13px] leading-snug text-ink-3">
                      <Landmark
                        size={14}
                        className="mt-0.5 shrink-0"
                        aria-hidden="true"
                      />
                      {authority.get(c.slug)}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
          <p className="callout callout-neutral mt-6" data-reveal>
            <strong>Not for:</strong> personal disputes, requests for money,
            or emergencies. If someone is in immediate danger, call{' '}
            <strong>112</strong>.
          </p>
        </section>

        {/* ── Principles ───────────────────────────────────────────── */}
        <section className="border-t border-line">
          <div className="site-container section-space">
            <div className="section-heading" data-reveal>
              <div>
                <p className="eyebrow">Built for accountability</p>
                <h2>Rules that keep the record credible</h2>
              </div>
            </div>
            <div
              className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-4"
              data-reveal-stagger
            >
              {PRINCIPLES.map(({ Icon, title, text }) => (
                <div key={title}>
                  <span className="icon-tile">
                    <Icon size={20} strokeWidth={1.75} aria-hidden="true" />
                  </span>
                  <h3 className="mt-4 text-[17px]">{title}</h3>
                  <p className="mt-2 text-[15px] leading-relaxed text-ink-2">
                    {text}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Agencies ─────────────────────────────────────────────── */}
        <section className="bg-ink text-white">
          <div
            className="site-container grid gap-10 py-16 lg:grid-cols-[1.2fr_1fr] lg:items-center"
            data-reveal
          >
            <div>
              <p className="eyebrow text-[#aab3bd]">
                <Building2 size={14} aria-hidden="true" /> For public agencies
              </p>
              <h2 className="mt-4 text-[clamp(24px,2.6vw,32px)] text-white">
                See the issues in the areas you cover and respond on the
                record.
              </h2>
              <p className="mt-4 max-w-xl leading-relaxed text-[#c9d0d7]">
                Each agency is onboarded with the states, LGAs and categories it
                is responsible for, and its staff see only those issues. Updates
                you post appear on each issue’s public timeline.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 lg:justify-end">
              <Link href="/government" className="button button-inverse">
                Agency sign in
              </Link>
              <a
                href="mailto:gov@grassrut.com"
                className="button border-[#5a6470] text-white hover:bg-white/10"
              >
                Request official access
              </a>
            </div>
          </div>
        </section>

        {/* ── Join ─────────────────────────────────────────────────── */}
        <section className="site-container section-space">
          <div
            className="panel flex flex-col gap-6 p-8 md:flex-row md:items-center md:justify-between"
            data-reveal
          >
            <div>
              <h2 className="text-2xl">Live in Nigeria, or follow from abroad?</h2>
              <p className="mt-2 max-w-2xl text-ink-2">
                Residents can report and back issues in their LGA. People in the
                diaspora can watch communities and share what’s happening.
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Link href="/signup" className="button button-primary">
                Create a free account
              </Link>
              <Link href="/login" className="button button-secondary">
                Sign in
              </Link>
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </>
  )
}
