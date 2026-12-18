'use client'
import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { hasSessionCookie } from '@/lib/session-cookie'

function clearPrivateDeviceData() {
  void import('@/lib/offline/privacy').then((m) => m.clearPrivateDeviceData())
}

/**
 * Clears private device data (drafts, outbox, keys) when the account signs
 * out or changes. The Supabase library is downloaded only once a session
 * cookie exists, so signed-out visitors on public pages never pay for it.
 * Also keeps <html data-auth> current after client-side navigation, which
 * picks the header's Sign in / Dashboard link.
 */
export default function AuthPrivacyBoundary() {
  const pathname = usePathname()
  const subscription = useRef<{ unsubscribe: () => void } | null>(null)

  useEffect(() => () => subscription.current?.unsubscribe(), [])

  useEffect(() => {
    const signedIn = hasSessionCookie(document.cookie)
    if (signedIn) document.documentElement.dataset.auth = '1'
    else delete document.documentElement.dataset.auth
    if (!signedIn || subscription.current) return

    let cancelled = false
    import('@/lib/supabase/client')
      .then(({ createClient }) => {
        if (cancelled || subscription.current) return
        let previous: string | null | undefined
        const { data } = createClient().auth.onAuthStateChange(
          (event, session) => {
            const next = session?.user.id ?? null
            if (event === 'SIGNED_OUT' || (previous && next !== previous))
              clearPrivateDeviceData()
            previous = next
          },
        )
        subscription.current = data.subscription
      })
      .catch(() => {
        // Retried on the next navigation.
      })
    return () => {
      cancelled = true
    }
  }, [pathname])

  return null
}
