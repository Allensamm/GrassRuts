'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from '@/components/ui/Link'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Eye, EyeOff, MailCheck } from 'lucide-react'

const schema = z
  .object({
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
        'Must contain at least one uppercase letter',
      )
      .refine(
        (p) => /[a-z]/.test(p),
        'Must contain at least one lowercase letter',
      )
      .refine((p) => /[0-9]/.test(p), 'Must contain at least one number'),
    confirmPassword: z.string(),
  })
  .refine((d) => d.password === d.confirmPassword, {
    message: "Passwords don't match",
    path: ['confirmPassword'],
  })

type FormData = z.infer<typeof schema>

export default function SignupPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [emailSent, setEmailSent] = useState('')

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
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: data.email, password: data.password }),
      })

      const json = await res.json()

      if (!res.ok) {
        setError(json.error || 'Could not create account. Try again.')
        return
      }

      if (json.needsEmailConfirmation === false) {
        router.push(json.needsProfile ? '/signup/profile' : '/dashboard')
        router.refresh()
      } else {
        setEmailSent(data.email)
      }
    } catch {
      setError('Network error. Check your connection.')
    } finally {
      setLoading(false)
    }
  }

  if (emailSent) {
    return (
      <div className="auth-form">
        <div>
          <div className="auth-card text-center">
            <span className="icon-tile mx-auto mb-5 h-12 w-12">
              <MailCheck size={24} strokeWidth={1.75} aria-hidden="true" />
            </span>
            <h1 className="mb-2">
              Check your email
            </h1>
            <p className="mb-4 text-ink-2">
              If this address can be registered, you will receive a confirmation
              link at
              <br />
              <span className="font-semibold text-ink">{emailSent}</span>
            </p>
            <p className="mt-4 text-sm text-ink-2">
              Already have an account?{' '}
              <Link href="/login" className="prose-link">
                Sign in
              </Link>{' '}
              or{' '}
              <Link
                href="/forgot-password"
                className="prose-link"
              >
                reset your password
              </Link>
              .
            </p>
            <p className="mt-3 text-sm leading-relaxed text-ink-3">
              Click the link in the email to activate your account. Check your
              spam folder if you don&apos;t see it.
            </p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="auth-form">
      <div>

        <div className="auth-card">
          <h1 className="mb-2">
            Create your account
          </h1>
          <p className="mb-7 text-ink-2">
            Free for every resident. Your account links your reports to your LGA.
          </p>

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
              <label
                htmlFor="password"
                className="field-label mb-1.5 block"
              >
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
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

            <div>
              <label
                htmlFor="confirmPassword"
                className="field-label mb-1.5 block"
              >
                Confirm password
              </label>
              <input
                type={showPassword ? 'text' : 'password'}
                placeholder="Re-enter your password"
                autoComplete="new-password"
                className="input"
                id="confirmPassword"
                aria-invalid={!!errors.confirmPassword}
                {...register('confirmPassword')}
              />
              {errors.confirmPassword && (
                <p className="field-error mt-1.5">
                  {errors.confirmPassword.message}
                </p>
              )}
            </div>

            {error && (
              <div
                role="alert"
                className="alert-error"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="button button-primary button-block"
            >
              {loading ? 'Creating account…' : 'Create account'}
            </button>
          </form>

          <p className="mt-4 text-[13.5px] leading-relaxed text-ink-3">
            By creating an account you agree to use Grassruts for shared community issues only, not personal grievances, and to our terms of use.
          </p>

          <p className="mt-6 border-t border-line pt-5 text-center text-[15px] text-ink-2">
            Already have an account?{' '}
            <Link
              href="/login"
              className="prose-link font-semibold"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
