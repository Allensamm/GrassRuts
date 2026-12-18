import PublicHeader from '@/components/layout/PublicHeader'
import PublicFooter from '@/components/layout/PublicFooter'
export default function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <>
      <PublicHeader />
      <main id="main-content" className="min-h-[65vh] flex-1">
        {children}
      </main>
      <PublicFooter />
    </>
  )
}
