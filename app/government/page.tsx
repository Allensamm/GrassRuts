'use client'

import Link from '@/components/ui/Link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Building2, Eye, EyeOff } from 'lucide-react'

export default function GovernmentLoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/government/auth/signin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error || 'Sign in failed.')
        return
      }
      router.push('/government/dashboard')
      router.refresh()
    } catch {
      setError('Network error. Check your connection.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex-1 py-12">
      <div className="site-container auth-grid">
        <div className="auth-card">
          <p className="eyebrow">
            <Building2 size={14} aria-hidden="true" /> Agency portal
          </p>
          <h1 className="mt-3 mb-2">Official sign in</h1>
          <p className="mb-7 text-ink-2">
            For verified staff of public agencies and local governments.
          </p>

          <form onSubmit={onSubmit} className="space-y-5">
            <div>
              <label htmlFor="gov-email" className="field-label mb-1.5 block">
                Official email address
              </label>
              <input
                id="gov-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@agency.gov.ng"
                className="input"
              />
            </div>
            <div>
              <label htmlFor="password" className="field-label mb-1.5 block">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="input pr-11"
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
            </div>
            {error && (
              <div role="alert" className="alert-error">
                {error}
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
            Not agency staff?{' '}
            <Link href="/login" className="prose-link font-semibold">
              Resident sign in
            </Link>
          </p>
        </div>

        <aside className="auth-aside pt-2" aria-labelledby="agency-why">
          <h2 id="agency-why" className="text-[18px]">
            What the portal gives your team
          </h2>
          <ul className="mt-5 space-y-4 text-[14.5px] leading-relaxed text-ink-2">
            <li className="flex gap-3">
              <span className="mono text-ink-3">01</span>
              A queue of high-priority issues in your LGA or state, ranked by
              resident support.
            </li>
            <li className="flex gap-3">
              <span className="mono text-ink-3">02</span>
              Official updates that appear on each issue’s public timeline and
              notify the residents who reported it.
            </li>
            <li className="flex gap-3">
              <span className="mono text-ink-3">03</span>
              Resolutions confirmed by the community, so finished work is
              recognised.
            </li>
          </ul>
          <div className="callout callout-neutral mt-7 text-[14.5px]">
            Need access for your agency? Email{' '}
            <a href="mailto:gov@grassrut.com" className="prose-link font-semibold">
              gov@grassrut.com
            </a>{' '}
            from your official address.
          </div>
        </aside>
      </div>
    </div>
  )
}
