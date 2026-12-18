import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@supabase/ssr'
import type { EmailOtpType } from '@supabase/supabase-js'

const EMAIL_TYPES = new Set<EmailOtpType>([
  'email',
  'signup',
  'invite',
  'magiclink',
  'recovery',
  'email_change',
])

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const token_hash = searchParams.get('token_hash')
  const type = searchParams.get('type')
  const code = searchParams.get('code')
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
  // Keep the same response so session cookie options and deletions survive.
  const response = NextResponse.redirect(
    `${appUrl}/login?error=confirmation_failed`,
  )
  response.headers.set('Cache-Control', 'private, no-store')
  response.headers.set('Referrer-Policy', 'no-referrer')

  if (code || (token_hash && EMAIL_TYPES.has(type as EmailOtpType))) {
    const supabase = createServerClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        cookies: {
          getAll() {
            return request.cookies.getAll()
          },
          setAll(cookiesToSet) {
            cookiesToSet.forEach(({ name, value, options }) =>
              response.cookies.set(name, value, options),
            )
          },
        },
      },
    )

    try {
      const { data, error } = code
        ? await supabase.auth.exchangeCodeForSession(code)
        : await supabase.auth.verifyOtp({
            token_hash: token_hash!,
            type: type as EmailOtpType,
          })
      if (error || !data.user || !data.session) return response

      // Only fixed, local destinations are allowed; never redirect to arbitrary `next` URLs.
      if (
        type === 'recovery' ||
        searchParams.get('next') === '/reset-password'
      ) {
        response.headers.set('Location', `${appUrl}/reset-password`)
        return response
      }
      // Check if user already completed profile setup
      const { data: profile } = await supabase
        .from('users')
        .select('id')
        .eq('id', data.user.id)
        .maybeSingle()

      const destination = profile
        ? `${appUrl}/dashboard`
        : `${appUrl}/signup/profile`
      response.headers.set('Location', destination)
    } catch {
      // Expired, invalid and failed exchanges all return to a safe sign-in page.
    }
  }

  return response
}
