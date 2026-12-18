import type { Metadata } from 'next'
import Link from '@/components/ui/Link'
import { ExternalLink, LogOut, ShieldCheck } from 'lucide-react'
import { requireAdmin } from '@/lib/admin/auth'
import AdminNav from '@/components/admin/AdminNav'
import { Brand } from '@/components/layout/Brand'
import { adminSignOutAction } from './actions'

export const metadata: Metadata = {
  title: 'Admin console — Grassruts',
  robots: { index: false, follow: false },
}

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const admin = await requireAdmin()
  return (
    <div className="flex min-h-screen bg-canvas">
      <aside className="app-sidebar hidden lg:flex" aria-label="Admin navigation">
        <div className="flex h-16 shrink-0 items-center gap-3 border-b border-line px-6">
          <Brand />
          <span className="mono rounded-[4px] bg-ink px-1.5 py-0.5 text-[11px] font-medium tracking-wide text-white">
            ADMIN
          </span>
        </div>
        <div className="flex flex-1 flex-col px-4 py-5">
          <AdminNav />
          <div className="mt-auto border-t border-line pt-5 text-[13px] text-ink-3">
            <p>Signed in as</p>
            <p className="mt-0.5 truncate font-semibold text-ink">
              {admin.email}
            </p>
            <p className="mt-3 leading-relaxed">
              Every change you make here is written to the activity log.
            </p>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="app-header">
          <p className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <ShieldCheck size={18} className="text-brand" aria-hidden="true" />
            Admin console
          </p>
          <div className="flex items-center gap-1">
            <Link href="/" className="button button-ghost button-sm">
              <ExternalLink size={15} aria-hidden="true" />
              <span className="hidden sm:inline">Public site</span>
            </Link>
            <form action={adminSignOutAction}>
              <button type="submit" className="button button-ghost button-sm">
                <LogOut size={15} aria-hidden="true" />
                <span className="hidden sm:inline">Sign out</span>
              </button>
            </form>
          </div>
        </header>
        <AdminNav compact />
        <main id="main-content" className="app-content">
          {children}
        </main>
      </div>
    </div>
  )
}
