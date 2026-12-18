'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { createClient } from '@/lib/supabase/client'
import type { State, LGA } from '@/types'

const schema = z.object({
  full_name: z.string().trim().min(2, 'Full name is required').max(255),
  state_id: z.string().min(1, 'Select your state'),
  lga_id: z.string().min(1, 'Select your LGA'),
  community: z.string().trim().max(255).optional(),
  is_diaspora: z.boolean(),
})

type FormData = z.infer<typeof schema>

export default function ProfileSetupPage() {
  const router = useRouter()
  const [states, setStates] = useState<State[]>([])
  const [lgas, setLgas] = useState<LGA[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { is_diaspora: false },
  })

  const selectedStateId = useWatch({ control, name: 'state_id' })
  const availableLgas = lgas.filter(
    (lga) => lga.state_id === Number(selectedStateId),
  )

  useEffect(() => {
    const supabase = createClient()
    supabase
      .from('states')
      .select('*')
      .order('name')
      .then(({ data }) => setStates(data || []))
  }, [])

  useEffect(() => {
    if (!selectedStateId) return
    let active = true
    const supabase = createClient()
    supabase
      .from('lgas')
      .select('*')
      .eq('state_id', parseInt(selectedStateId))
      .order('name')
      .then(({ data }) => {
        if (active) setLgas(data || [])
      })
    return () => {
      active = false
    }
  }, [selectedStateId])

  const onSubmit = async (data: FormData) => {
    setLoading(true)
    setError('')

    if (!availableLgas.some((lga) => lga.id === Number(data.lga_id))) {
      setError('Select an LGA from your chosen state.')
      setLoading(false)
      return
    }

    try {
      const supabase = createClient()
      const {
        data: { user },
      } = await supabase.auth.getUser()

      if (!user) {
        router.push('/login')
        return
      }

      const { data: existing } = await supabase
        .from('users')
        .select('id')
        .eq('id', user.id)
        .maybeSingle()
      if (existing) {
        router.replace('/dashboard')
        return
      }

      const { error: upsertError } = await supabase.from('users').insert({
        id: user.id,
        email: user.email,
        full_name: data.full_name,
        lga_id: parseInt(data.lga_id),
        community: data.community || null,
        is_diaspora: data.is_diaspora,
      })

      if (upsertError) {
        setError(
          'Could not save your profile. Please check your details and try again.',
        )
        return
      }

      router.push('/dashboard')
      router.refresh()
    } catch {
      setError(
        'Could not save your profile. Check your connection and try again.',
      )
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="auth-form">
      <div>

        <div className="auth-card">
          <h1 className="mb-2">
            Set up your profile
          </h1>
          <p className="mb-7 text-ink-2">
            Your LGA decides which issues you can report and back. Choose the
            area where you live.
          </p>

          <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
            {/* Full name */}
            <div>
              <label
                htmlFor="full_name"
                className="field-label mb-1.5 block"
              >
                Full name
              </label>
              <input
                type="text"
                placeholder="e.g. Chukwuemeka Okonkwo"
                className="input"
                id="full_name"
                aria-invalid={!!errors.full_name}
                {...register('full_name')}
              />
              {errors.full_name && (
                <p className="field-error mt-1.5">
                  {errors.full_name.message}
                </p>
              )}
            </div>

            {/* State */}
            <div>
              <label
                htmlFor="state_id"
                className="field-label mb-1.5 block"
              >
                State
              </label>
              <select
                className="select"
                id="state_id"
                aria-invalid={!!errors.state_id}
                {...register('state_id', {
                  onChange: () => setValue('lga_id', ''),
                })}
              >
                <option value="">Select your state</option>
                {states.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {errors.state_id && (
                <p className="field-error mt-1.5">
                  {errors.state_id.message}
                </p>
              )}
            </div>

            {/* LGA */}
            <div>
              <label
                htmlFor="lga_id"
                className="field-label mb-1.5 block"
              >
                Local Government Area (LGA)
              </label>
              <select
                className="select"
                disabled={!selectedStateId}
                id="lga_id"
                aria-invalid={!!errors.lga_id}
                {...register('lga_id')}
              >
                <option value="">Select your LGA</option>
                {availableLgas.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
              </select>
              {errors.lga_id && (
                <p className="field-error mt-1.5">
                  {errors.lga_id.message}
                </p>
              )}
            </div>

            {/* Community */}
            <div>
              <label
                htmlFor="community"
                className="field-label mb-1.5 block"
              >
                Community or ward{' '}
                <span className="field-optional">(optional)</span>
              </label>
              <input
                id="community"
                type="text"
                placeholder="e.g. Agbara, Ward 3"
                className="input"
                {...register('community')}
              />
              {errors.community && (
                <p className="field-error mt-1.5">
                  {errors.community.message}
                </p>
              )}
            </div>

            {/* Diaspora */}
            <div className="flex items-start gap-3 rounded-[6px] border border-line bg-canvas p-4">
              <input
                id="is_diaspora"
                type="checkbox"
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--brand)]"
                {...register('is_diaspora')}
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
              {loading ? 'Setting up your account…' : 'Finish setting up'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
