import Link from '@/components/ui/Link'
import { WifiOff } from 'lucide-react'
export default function OfflinePage() {
  return (
    <main
      id="main-content"
      className="flex min-h-screen flex-1 items-center bg-canvas"
    >
      <div className="site-container max-w-xl">
        <div className="panel p-8">
          <span className="icon-tile">
            <WifiOff size={20} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h1 className="mt-5 text-2xl">You’re offline</h1>
          <p className="mt-3 leading-relaxed text-ink-2">
            Reconnect to view community reports. Private account pages are not
            stored for offline browsing. If you were writing a report, keep its
            tab open; saved reports can be retried there while you’re signed in.
          </p>
          <Link href="/dashboard" className="button button-primary mt-6">
            Try again
          </Link>
        </div>
      </div>
    </main>
  )
}
