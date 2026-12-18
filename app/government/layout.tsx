import PublicHeader from '@/components/layout/PublicHeader'
import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Agency portal — Grassruts',
  description: 'Government portal for managing escalated community issues.',
}

export default function GovernmentLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <PublicHeader />
      <div id="main-content" className="flex flex-1 flex-col">
        {children}
      </div>
    </div>
  )
}
