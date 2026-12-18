import Link from '@/components/ui/Link'
import PublicHeader from '@/components/layout/PublicHeader'
import PublicFooter from '@/components/layout/PublicFooter'

export default function NotFound() {
  return (
    <>
      <PublicHeader />
      <main id="main-content" className="flex-1 bg-canvas">
        <div className="site-container max-w-2xl py-20">
          <p className="eyebrow">Error 404</p>
          <h1 className="mt-3 text-[clamp(28px,3.4vw,40px)]">
            Page not found
          </h1>
          <p className="mt-4 text-lg leading-relaxed text-ink-2">
            The page may have moved, or the address may be mistyped. If you
            followed a link to an issue, it may have been removed by
            moderation.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/explore" className="button button-primary">
              Browse public reports
            </Link>
            <Link href="/" className="button button-secondary">
              Go to the home page
            </Link>
          </div>
        </div>
      </main>
      <PublicFooter />
    </>
  )
}
