import type { Metadata } from 'next'
import { IBM_Plex_Mono, IBM_Plex_Sans } from 'next/font/google'
import AuthPrivacyBoundary from '@/components/AuthPrivacyBoundary'
import ServiceWorkerRegistration from '@/components/ServiceWorkerRegistration'
import MotionRoot from '@/components/motion/MotionRoot'
import { HEAD_SCRIPT } from '@/lib/head-script'
import './globals.css'

// Not preloaded: text shows at once in a size-matched system font, and the
// font files never compete with the page on a slow connection. In data saver
// mode the CSS switches to system fonts, so they are not downloaded at all.
const plexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
  variable: '--font-plex-sans',
})

const plexMono = IBM_Plex_Mono({
  subsets: ['latin'],
  display: 'swap',
  preload: false,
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
        <script dangerouslySetInnerHTML={{ __html: HEAD_SCRIPT }} />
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
