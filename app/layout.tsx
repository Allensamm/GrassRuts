import type { Metadata } from 'next'
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google'
import AuthPrivacyBoundary from '@/components/AuthPrivacyBoundary'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'
import MotionRoot from '@/components/motion/MotionRoot'
import './globals.css'

const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-plex-sans',
})

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-plex-mono',
  weight: ['400', '500'],
})

export const metadata: Metadata = {
  title: 'Grassruts — Report and track community issues in Nigeria',
  description:
    'An independent public record of local issues across Nigeria. Report roads, water, power and safety problems in your LGA, and follow them until residents confirm the fix.',
  keywords: [
    'Nigeria',
    'civic tech',
    'community',
    'government',
    'issues',
    'LGA',
  ],
  openGraph: {
    title: 'Grassruts — Report and track community issues in Nigeria',
    description:
      'An independent public record of local issues, agency responses and community-verified fixes.',
    type: 'website',
  },
  manifest: '/manifest.webmanifest',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'Grassruts',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="en"
      className={`${plexSans.variable} ${plexMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <head>
        {/* Before first paint: lets CSS know JavaScript and motion are available. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "document.documentElement.dataset.motion=matchMedia('(prefers-reduced-motion: reduce)').matches?'reduce':'ok'",
          }}
        />
      </head>
      <body className="min-h-full flex flex-col bg-white font-sans">
        <a href="#main-content" className="skip-link">
          Skip to content
        </a>
        <ServiceWorkerRegistration />
        <AuthPrivacyBoundary />
        <MotionRoot />
        {children}
      </body>
    </html>
  )
}
