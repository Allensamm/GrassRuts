'use client'

import { Suspense, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from '@/components/ui/Link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff } from 'lucide-react'

const schema = z.object({
  email: z.string().email('Enter a valid email address'),
  password: z.string().min(1, 'Enter your password'),
})

type FormData = z.infer<typeof schema>

function LoginForm() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const displayedError =
    error ||
    (searchParams.get('error') === 'confirmation_failed'
      ? 'This email link is invalid or has expired. Try signing in if your email is already confirmed, or sign up again to request a fresh confirmation link. For password recovery, request a new reset link.'
      : '')

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
  })

  const onSubmit = async (data: FormData) => {
    setLoading(true)
    setError('')

    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data),
      })

      const json = await res.json()

      if (!res.ok) {
        if (json.error === 'email_not_confirmed') {
          setError(
            'Please confirm your email first — check your inbox for a verification link.',
          )
        } else {
          setError(json.error || 'Sign in failed. Try again.')
        }
        return
      }

      router.push(json.needsProfile ? '/signup/profile' : '/dashboard')
      router.refresh()
    } catch {
      setError('Network error. Check your connection.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-form">
      <div>

        <div className="auth-card">
          <h1 className="mb-2">
            Sign in
          </h1>
          <p className="mb-7 text-ink-2">Use the email and password for your Grassruts account.</p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="field-label mb-1.5 block"
              >
                Email
              </label>
              <input
                type="email"
                placeholder="you@example.com"
                autoComplete="email"
                className="input"
                id="email"
                aria-invalid={!!errors.email}
                {...register('email')}
              />
              {errors.email && (
                <p className="field-error mt-1.5">
                  {errors.email.message}
                </p>
              )}
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label
                  htmlFor="password"
                  className="field-label block"
                >
                  Password
                </label>
                <Link
                  href="/forgot-password"
                  className="prose-link text-sm"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  className="input pr-11"
                  id="password"
                  aria-invalid={!!errors.password}
                  {...register('password')}
                />
                <button
                  type="button"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-1 top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-[4px] text-ink-3 hover:text-ink"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              {errors.password && (
                <p className="field-error mt-1.5">
                  {errors.password.message}
                </p>
              )}
            </div>

            {displayedError && (
              <div
                role="alert"
                className="alert-error"
              >
                {displayedError}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="button button-primary button-block"
            >
              {loading ? 'Signing in…' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 border-t border-line pt-5 text-center text-[15px] text-ink-2">
            Don&apos;t have an account?{' '}
            <Link
              href="/signup"
              className="prose-link font-semibold"
            >
              Create one
            </Link>
          </p>
        </div>

        <p className="mt-5 text-center text-sm text-ink-3">
          Work for a public agency?{' '}
          <Link href="/government" className="prose-link font-medium">
            Use the agency portal
          </Link>
        </p>
      </div>
    </div>
  )
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={<p className="text-center text-sm">Loading sign in…</p>}
    >
      <LoginForm />
    </Suspense>
  )
}
