'use client'

import { clearPrivateDeviceData } from '@/lib/offline/privacy'
import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  LogOut,
  Save,
  FileText,
  Users,
  CheckCircle2,
  Globe,
  MapPin,
} from 'lucide-react'
import Link from '@/components/ui/Link'
import PageIntro from '@/components/ui/PageIntro'

export default function ProfilePage() {
  const router = useRouter()
  const [profile, setProfile] = useState<{
    lga: { name: string; state: { name: string }[] }[]
  } | null>(null)
  const [form, setForm] = useState({
    full_name: '',
    community: '',
    is_diaspora: false,
  })
  const [stats, setStats] = useState({ created: 0, joined: 0, resolved: 0 })
  const [saving, setSaving] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) {
        router.push('/login')
        return
      }

      const [{ data }, { count: joinedCount }, { data: createdIssues }] =
        await Promise.all([
          supabase
            .from('users')
            .select(
              'full_name, community, is_diaspora, lga:lgas(name, state:states(name))',
            )
            .eq('id', user.id)
            .single(),
          supabase
            .from('reports')
            .select('id', { count: 'exact', head: true })
            .eq('user_id', user.id),
          supabase
            .from('issues')
            .select('id, status')
            .eq('created_by', user.id),
        ])

      if (data) {
        setProfile(data)
        setForm({
          full_name: data.full_name ?? '',
          community: data.community ?? '',
          is_diaspora: data.is_diaspora ?? false,
        })
      }

      const created = createdIssues?.length ?? 0
      const resolved =
        createdIssues?.filter(
          (i) => i.status === 'resolved' || i.status === 'verified',
        ).length ?? 0
      setStats({ created, joined: joinedCount ?? 0, resolved })
    })
  }, [router])

  const save = async () => {
    if (!form.full_name.trim() || form.full_name.length < 2) {
      setError('Full name must be at least 2 characters')
      return
    }
    setSaving(true)
    setError('')
    setSuccess(false)
    const res = await fetch('/api/profile', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    const json = await res.json()
    setSaving(false)
    if (!res.ok) {
      setError(json.error ?? 'Failed to save')
      return
    }
    setSuccess(true)
    router.refresh()
    setTimeout(() => setSuccess(false), 3000)
  }

  const logout = async () => {
    const supabase = createClient()
    await clearPrivateDeviceData()
    await supabase.auth.signOut()
    router.refresh()
    router.push('/login')
  }

  if (!profile) {
    return (
      <div className="app-content" aria-busy="true" aria-label="Loading account">
        <div className="shimmer h-8 w-64 rounded-[4px]" />
        <div className="mt-3 shimmer h-4 w-96 max-w-full rounded-[4px]" />
        <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="shimmer h-80 rounded-[6px]" />
          <div className="shimmer hidden h-56 rounded-[6px] lg:block" />
        </div>
      </div>
    )
  }

  const lga = Array.isArray(profile.lga) ? profile.lga[0] : profile.lga
  const state = Array.isArray(lga?.state) ? lga.state[0] : lga?.state

  const initials = form.full_name
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  return (
    <div className="app-content">
      <PageIntro
        eyebrow="Account"
        title="Your account"
        description="Manage the details linked to your reports. Your name is never shown publicly."
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-6">
          <section className="panel" aria-labelledby="details-heading">
            <div className="panel-header">
              <h2 id="details-heading">Your details</h2>
            </div>
            <div className="panel-body space-y-6">
              <div className="flex items-center gap-4">
                <span className="grid h-14 w-14 place-items-center rounded-[6px] bg-brand-tint text-xl font-semibold text-brand-ink">
                  {initials || '?'}
                </span>
                <div>
                  <p className="font-semibold text-ink">{form.full_name}</p>
                  <p className="text-sm text-ink-2">
                    {form.is_diaspora ? 'Diaspora account' : 'Resident'}
                    {lga?.name ? ` · ${lga.name}` : ''}
                    {state?.name ? `, ${state.name}` : ''}
                  </p>
                </div>
              </div>

              <div className="field">
                <label htmlFor="full_name" className="field-label">
                  Full name
                </label>
                <span className="field-hint">
                  Used for your account only. It is not shown on reports.
                </span>
                <input
                  id="full_name"
                  type="text"
                  autoComplete="name"
                  className="input max-w-md"
                  value={form.full_name}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, full_name: e.target.value }))
                  }
                />
              </div>

              <div className="field">
                <label htmlFor="community" className="field-label">
                  Community or ward{' '}
                  <span className="field-optional">(optional)</span>
                </label>
                <input
                  id="community"
                  type="text"
                  placeholder="e.g. Agbara, Ward 3"
                  className="input max-w-md"
                  value={form.community}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, community: e.target.value }))
                  }
                />
              </div>

              <div className="field">
                <span className="field-label">Local Government Area</span>
                <p className="flex max-w-md items-center gap-2 rounded-[4px] border border-line bg-canvas px-3 py-2.5 text-ink-2">
                  <MapPin size={16} className="shrink-0 text-ink-3" aria-hidden="true" />
                  {lga?.name ?? '—'}
                  {state?.name ? `, ${state.name}` : ''}
                </p>
                <span className="field-hint">
                  Your LGA is locked to keep support counts honest. To change it,{' '}
                  <Link href="/contact" className="prose-link">
                    contact us
                  </Link>
                  .
                </span>
              </div>

              <div className="flex items-start gap-3 rounded-[6px] border border-line bg-canvas p-4">
                <input
                  id="is_diaspora"
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                  checked={form.is_diaspora}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, is_diaspora: e.target.checked }))
                  }
                />
                <label htmlFor="is_diaspora">
                  <span className="field-label block">
                    I currently live outside Nigeria
                  </span>
                  <span className="field-hint mt-0.5 block">
                    Diaspora accounts can watch and share issues, but cannot
                    report or back them.
                  </span>
                </label>
              </div>

              {error && (
                <p role="alert" className="alert-error">
                  {error}
                </p>
              )}
              {success && (
                <p role="status" className="alert-success flex items-center gap-2">
                  <CheckCircle2 size={16} aria-hidden="true" /> Your details
                  have been saved.
                </p>
              )}
            </div>
            <div className="panel-footer flex flex-wrap items-center justify-between gap-3">
              <button
                onClick={save}
                disabled={saving}
                className="button button-primary"
              >
                <Save size={16} aria-hidden="true" />
                {saving ? 'Saving…' : 'Save changes'}
              </button>
            </div>
          </section>

          <section className="panel" aria-labelledby="session-heading">
            <div className="panel-body flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 id="session-heading" className="text-[15px]">
                  Sign out
                </h2>
                <p className="mt-0.5 text-sm text-ink-2">
                  Signs you out and clears saved drafts from this device.
                </p>
              </div>
              <button onClick={logout} className="button button-secondary">
                <LogOut size={16} aria-hidden="true" />
                Sign out
              </button>
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="panel" aria-labelledby="activity-heading">
            <div className="panel-header">
              <h2 id="activity-heading">Your activity</h2>
            </div>
            <dl className="divide-y divide-line">
              {[
                { icon: FileText, value: stats.created, label: 'Issues you reported' },
                { icon: Users, value: stats.joined, label: 'Issues you backed' },
                { icon: CheckCircle2, value: stats.resolved, label: 'Of yours resolved' },
              ].map(({ icon: Icon, value, label }) => (
                <div key={label} className="flex items-center gap-3 px-5 py-3.5">
                  <Icon size={17} className="shrink-0 text-ink-3" aria-hidden="true" />
                  <dt className="flex-1 text-[14px] text-ink-2">{label}</dt>
                  <dd className="text-[20px] font-semibold tabular text-ink">
                    {value}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="panel-footer">
              <Link href="/my-reports" className="text-link text-sm">
                View my reports
              </Link>
            </div>
          </section>

          {form.is_diaspora && (
            <p className="callout callout-info text-[14px]">
              <strong>Diaspora mode is on.</strong> You can browse and share
              issues but cannot submit reports. Turn it off if you are living
              in Nigeria.
            </p>
          )}
          <p className="flex items-start gap-2 text-[13.5px] text-ink-3">
            <Globe size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>
              Want your data or account deleted? Email{' '}
              <a href="mailto:privacy@grassruts.com" className="prose-link">
                privacy@grassruts.com
              </a>
              .
            </span>
          </p>
        </aside>
      </div>
    </div>
  )
}
