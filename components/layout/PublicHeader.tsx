import Link from 'next/link'
import { Plus } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { Brand } from './Brand'
import NoticeBar from './NoticeBar'
import PublicNav from './PublicNav'

export default async function PublicHeader() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  return (
    <>
      <NoticeBar />
      <header className="site-header">
        <div className="site-container flex min-h-16 items-center justify-between gap-4 py-2">
          <Brand descriptor />
          <PublicNav className="hidden items-center gap-1 md:flex" />
          <div className="flex items-center gap-2">
            <Link
              href={user ? '/dashboard' : '/login'}
              className="nav-link"
            >
              {user ? 'Dashboard' : 'Sign in'}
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
