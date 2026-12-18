'use client'

import { useState } from 'react'
import Link from '@/components/ui/Link'
import { MailCheck } from 'lucide-react'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [loading, setLoading] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) {
        const json = await res.json()
        setError(json.error || 'Something went wrong.')
        return
      }
      setSent(true)
    } catch {
      setError('Network error. Check your connection.')
    } finally {
      setLoading(false)
    }
  }

  if (sent) {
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
              We sent a password reset link to
              <br />
              <span className="font-semibold text-ink">{email}</span>
            </p>
            <p className="text-sm text-ink-3">
              Didn&apos;t get it? Check your spam folder.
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
            Reset your password
          </h1>
          <p className="mb-7 text-ink-2">
            Enter your email and we&apos;ll send you a reset link.
          </p>
          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label
                htmlFor="email"
                className="field-label mb-1.5 block"
              >
                Email
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="input"
              />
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
              {loading ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
          <p className="mt-6 border-t border-line pt-5 text-center text-[15px] text-ink-2">
            <Link
              href="/login"
              className="prose-link font-semibold"
            >
              Back to sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  )
}
