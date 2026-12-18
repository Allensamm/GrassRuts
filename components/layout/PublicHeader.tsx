import Link from '@/components/ui/Link'
import { Plus } from 'lucide-react'
import { Brand } from './Brand'
import NoticeBar from './NoticeBar'
import PublicNav from './PublicNav'

/**
 * Identical for every visitor, so the pages that use it can be cached. The
 * account link is chosen in the browser before first paint from the session
 * cookie (see app/layout.tsx); the server checks the session itself on every
 * page that needs an account.
 */
export default function PublicHeader() {
  return (
    <>
      <NoticeBar />
      <header className="site-header">
        <div className="site-container flex min-h-16 items-center justify-between gap-4 py-2">
          <Brand descriptor />
          <PublicNav className="hidden items-center gap-1 md:flex" />
          <div className="flex items-center gap-2">
            <Link href="/login" className="nav-link auth-out">
              Sign in
            </Link>
            <Link href="/dashboard" className="nav-link auth-in">
              Dashboard
            </Link>
            <Link href="/report" className="button button-primary button-sm">
              <Plus size={16} aria-hidden="true" />
              <span className="hidden sm:inline">Report an issue</span>
              <span className="sm:hidden">Report</span>
            </Link>
          </div>
        </div>
        <PublicNav className="site-container scrollbar-hide -mt-1 flex items-center gap-1 overflow-x-auto pb-1 md:hidden" />
      </header>
    </>
  )
}
