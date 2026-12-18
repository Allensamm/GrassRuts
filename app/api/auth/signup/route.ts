import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { rateLimit, getClientIp } from '@/lib/rate-limit'
import { isDisposableEmail } from '@/lib/disposable-emails'
import { z } from 'zod'

const schema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254)
    .email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128, 'Password must be at most 128 characters')
    .refine(
      (p) => /[A-Z]/.test(p),
      'Password must contain at least one uppercase letter',
    )
    .refine(
      (p) => /[a-z]/.test(p),
      'Password must contain at least one lowercase letter',
    )
    .refine(
      (p) => /[0-9]/.test(p),
      'Password must contain at least one number',
    ),
})

export async function POST(request: NextRequest) {
  // Rate limit: 5 signups per IP per hour to slow down bulk account creation
  const ip = getClientIp(request)
  const rl = await rateLimit({
    key: `auth:signup:${ip}`,
    limit: 5,
    windowMs: 60 * 60 * 1000,
  })
  if (!rl.success) {
    return NextResponse.json(
      {
        error:
          'Too many accounts created from this address. Please try again later.',
      },
      {
        status: 429,
        headers: {
          'Retry-After': String(Math.ceil((rl.resetAt - Date.now()) / 1000)),
        },
      },
    )
  }

  try {
    const body = await request.json()
    const { email, password } = schema.parse(body)

    if (isDisposableEmail(email)) {
      return NextResponse.json(
        {
          error:
            'Temporary or disposable email addresses are not allowed. Please use a permanent email.',
        },
        { status: 400 },
      )
    }

    const supabase = await createClient()

    const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${appUrl}/api/auth/confirm`,
      },
    })

    if (error) {
      // Give duplicate accounts the same response as a pending confirmation.
      if (
        error.code === 'user_already_exists' ||
        error.code === 'email_exists'
      ) {
        return NextResponse.json({
          success: true,
          needsEmailConfirmation: true,
        })
      }
      return NextResponse.json(
        {
          error:
            'Could not create your account. Try again later, or sign in if you already have an account.',
        },
        { status: error.status === 429 ? 429 : 400 },
      )
    }

    // Confirmation-required signups have no authenticated session. Do not query
    // private profiles or return Supabase's real/obfuscated user payload here.
    if (!data.session || !data.user) {
      return NextResponse.json({ success: true, needsEmailConfirmation: true })
    }

    // Check if user already has a profile
    const { data: existingProfile } = await supabase
      .from('users')
      .select('id')
      .eq('id', data.user.id)
      .maybeSingle()

    return NextResponse.json({
      success: true,
      needsEmailConfirmation: false,
      needsProfile: !existingProfile,
    })
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: 'Invalid request body' },
        { status: 400 },
      )
    }
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: error.issues[0].message },
        { status: 400 },
      )
    }
    return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
  }
}
