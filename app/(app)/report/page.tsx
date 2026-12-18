'use client'

import Image from 'next/image'
import { useState, useRef } from 'react'
import { useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Camera,
  Check,
  Clock,
  CloudOff,
  Eye,
  Loader2,
  LocateFixed,
  MapPin,
  Save,
  X,
} from 'lucide-react'
import CategoryIcon from '@/components/ui/CategoryIcon'
import { useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { compressPhoto } from '@/lib/compress-photo'
import { initCrypto } from '@/lib/offline/crypto'
import { draftStore } from '@/lib/offline/idb'
import { enqueueReport } from '@/lib/offline/queue'

const CATEGORIES = [
  {
    slug: 'infrastructure',
    name: 'Roads & infrastructure',
    icon: '🛣️',
    description: 'Roads, bridges, drainage, streetlights',
  },
  {
    slug: 'water',
    name: 'Water supply',
    icon: '💧',
    description: 'Public water supply, boreholes, sewage',
  },
  {
    slug: 'electricity',
    name: 'Electricity',
    icon: '⚡',
    description: 'Outages, transformers, exposed cables',
  },
  {
    slug: 'public_health',
    name: 'Public health',
    icon: '🏥',
    description: 'Clinics, sanitation, disease risks',
  },
  {
    slug: 'security',
    name: 'Community safety',
    icon: '🔒',
    description: 'Unsafe areas, lighting, policing gaps',
  },
  {
    slug: 'education',
    name: 'Education',
    icon: '🏫',
    description: 'Public schools and their facilities',
  },
  {
    slug: 'environment',
    name: 'Environment',
    icon: '🌍',
    description: 'Flooding, erosion, dumping, pollution',
  },
  {
    slug: 'other',
    name: 'Other issues',
    icon: '❓',
    description: 'Other shared community problems',
  },
]

const STEP_ORDER = [
  'category',
  'details',
  'location',
  'photos',
  'similar',
] as const
type Step = (typeof STEP_ORDER)[number] | 'success'

interface FormState {
  category_slug: string
  category_name: string
  category_icon: string
  title: string
  description: string
  address: string
  community: string
  lat: number | null
  lng: number | null
  photo_urls: string[]
}

export default function ReportPage() {
  const router = useRouter()
  const [draftOwner, setDraftOwner] = useState<string | null>(null)
  const [draftReady, setDraftReady] = useState(false)
  const [draftMessage, setDraftMessage] = useState('')
  const submissionKey = useRef<string | null>(null)
  const [step, setStep] = useState<Step>('category')
  const [form, setForm] = useState<FormState>({
    category_slug: '',
    category_name: '',
    category_icon: '',
    title: '',
    description: '',
    address: '',
    community: '',
    lat: null,
    lng: null,
    photo_urls: [],
  })
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [locating, setLocating] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [similarIssues, setSimilarIssues] = useState<
    { id: string; title: string; description: string; report_count: number }[]
  >([])
  const [loadingSimilar, setLoadingSimilar] = useState(false)
  const [createdIssueId, setCreatedIssueId] = useState<string | null>(null)
  const [isDisaspora, setIsDisaspora] = useState<boolean | null>(null)
  const [queuedOffline, setQueuedOffline] = useState(false)
  /** Set when moderation saved the report hidden, pending a person's check. */
  const [heldReason, setHeldReason] = useState<string | null>(null)
  /** "Gwagwalada, FCT": the only area this account can report in. */
  const [homeArea, setHomeArea] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      setDraftOwner(user.id)
      try {
        await initCrypto(user.id)
        const draft = await draftStore.load(user.id)
        if (draft?.form) {
          setForm(draft.form as FormState)
          setDraftMessage('Your saved draft is ready to continue.')
        }
      } catch {
        setDraftMessage(
          'Draft saving is unavailable in this browser. Keep this tab open.',
        )
      }
      setDraftReady(true)
      supabase
        .from('users')
        .select('is_diaspora, lga:lgas(name, state:states(name))')
        .eq('id', user.id)
        .single()
        .then(({ data }) => {
          setIsDisaspora(data?.is_diaspora ?? false)
          const lga = Array.isArray(data?.lga) ? data.lga[0] : data?.lga
          const state = Array.isArray(lga?.state) ? lga.state[0] : lga?.state
          if (lga?.name)
            setHomeArea([lga.name, state?.name].filter(Boolean).join(', '))
        })
    })
  }, [])

  useEffect(() => {
    if (!draftReady || !draftOwner || step === 'success') return
    const timeout = setTimeout(
      () =>
        draftStore
          .save(draftOwner, form)
          .then(() =>
            setDraftMessage(
              'Draft saved on this device while you’re signed in.',
            ),
          )
          .catch(() =>
            setDraftMessage('Could not save this draft. Keep this tab open.'),
          ),
      600,
    )
    return () => clearTimeout(timeout)
  }, [form, draftReady, draftOwner, step])

  const stepIndex =
    step === 'success' ? STEP_ORDER.length : STEP_ORDER.indexOf(step)

  const goBack = () => {
    if (step === 'category') router.back()
    else if (step === 'details') setStep('category')
    else if (step === 'location') setStep('details')
    else if (step === 'photos') setStep('location')
    else if (step === 'similar') setStep('photos')
  }

  const selectCategory = (cat: (typeof CATEGORIES)[0]) => {
    setForm((f) => ({
      ...f,
      category_slug: cat.slug,
      category_name: cat.name,
      category_icon: cat.icon,
    }))
    setStep('details')
  }

  const validateDetails = () => {
    const e: Record<string, string> = {}
    if (form.title.trim().length < 10)
      e.title = 'Title must be at least 10 characters'
    if (form.description.trim().length < 20)
      e.description = 'Description must be at least 20 characters'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  const detectLocation = () => {
    if (!navigator.geolocation) return
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords
        setForm((f) => ({ ...f, lat, lng }))
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lng}&format=json`,
            { headers: { 'Accept-Language': 'en' } },
          )
          const data = await res.json()
          const parts =
            (data.display_name as string)?.split(',').slice(0, 3).join(', ') ??
            ''
          setForm((f) => ({ ...f, address: parts }))
        } catch {}
        setLocating(false)
      },
      () => setLocating(false),
      { timeout: 10000 },
    )
  }

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? [])
    if (!files.length) return
    if (form.photo_urls.length + files.length > 3) {
      setErrors((prev) => ({ ...prev, photos: 'Maximum 3 photos allowed' }))
      e.target.value = ''
      return
    }
    setErrors((prev) => ({ ...prev, photos: '' }))
    setUploading(true)
    const supabase = createClient()
    const urls: string[] = []
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setErrors((prev) => ({
        ...prev,
        photos: 'Sign in before uploading photos.',
      }))
      setUploading(false)
      return
    }
    for (const file of files) {
      try {
        const photo = await compressPhoto(file)
        const path = `${user.id}/${crypto.randomUUID()}.jpg`
        const { error } = await supabase.storage
          .from('evidence')
          .upload(path, photo, { upsert: false, contentType: 'image/jpeg' })
        if (error)
          throw new Error(
            'Upload failed. Please check your connection and try again.',
          )
        const { data } = supabase.storage.from('evidence').getPublicUrl(path)
        urls.push(data.publicUrl)
      } catch (error) {
        setErrors((prev) => ({
          ...prev,
          photos:
            error instanceof Error
              ? error.message
              : 'Could not upload this photo.',
        }))
      }
    }
    if (urls.length > 0)
      setForm((f) => ({ ...f, photo_urls: [...f.photo_urls, ...urls] }))
    setUploading(false)
    e.target.value = ''
  }

  const removePhoto = (url: string) => {
    setForm((f) => ({
      ...f,
      photo_urls: f.photo_urls.filter((u) => u !== url),
    }))
  }

  const goToSimilar = async () => {
    setLoadingSimilar(true)
    try {
      const res = await fetch(
        `/api/issues/similar?category_slug=${form.category_slug}`,
      )
      const json = await res.json()
      setSimilarIssues(json.issues ?? [])
    } catch {
      setSimilarIssues([])
    }
    setLoadingSimilar(false)
    setStep('similar')
  }

  const submitNewIssue = async () => {
    setSubmitting(true)
    setSubmitError('')

    // Offline path: queue to IndexedDB, submit later via background sync
    if (!navigator.onLine) {
      try {
        await enqueueReport({
          category_slug: form.category_slug,
          title: form.title,
          description: form.description,
          address: form.address || undefined,
          community: form.community || undefined,
          lat: form.lat,
          lng: form.lng,
          photo_urls: form.photo_urls.length ? form.photo_urls : undefined,
        })
        setQueuedOffline(true)
        setStep('success')
        if (draftOwner) await draftStore.remove(draftOwner)
      } catch {
        setSubmitError('Could not queue report. Please try again.')
      }
      setSubmitting(false)
      return
    }

    try {
      submissionKey.current ??= crypto.randomUUID()
      const res = await fetch('/api/issues', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Idempotency-Key': submissionKey.current,
        },
        body: JSON.stringify(form),
      })
      const json = await res.json()
      if (!res.ok) {
        setSubmitError(json.error ?? 'Failed to submit')
        setSubmitting(false)
        return
      }
      setCreatedIssueId(json.issue_id)
      if (json.held)
        setHeldReason(
          json.reason || 'A moderator will check it before it is published.',
        )
      setStep('success')
      if (draftOwner) await draftStore.remove(draftOwner)
    } catch {
      setSubmitError('Network error. Try again.')
      setSubmitting(false)
    }
  }

  const joinIssue = async (issueId: string) => {
    setSubmitting(true)
    setSubmitError('')
    try {
      const res = await fetch(`/api/issues/${issueId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          description: form.description,
          photo_urls: form.photo_urls,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setSubmitError(json.error ?? 'Failed to add report')
        setSubmitting(false)
        return
      }
      setCreatedIssueId(issueId)
      setStep('success')
      if (draftOwner) await draftStore.remove(draftOwner)
    } catch {
      setSubmitError('Network error. Try again.')
      setSubmitting(false)
    }
  }

  const STEP_LABELS: Record<(typeof STEP_ORDER)[number], string> = {
    category: 'Category',
    details: 'Details',
    location: 'Location',
    photos: 'Photos',
    similar: 'Review',
  }
  const STEP_TITLES: Record<(typeof STEP_ORDER)[number], string> = {
    category: 'What kind of problem is it?',
    details: 'Describe the problem',
    location: 'Where is it?',
    photos: 'Add photos (optional)',
    similar: similarIssues.length > 0 ? 'Has this already been reported?' : 'Check and submit',
  }

  if (isDisaspora === true) {
    return (
      <div className="app-content">
        <div className="panel mx-auto max-w-xl p-8 text-center">
          <span className="icon-tile mx-auto h-12 w-12">
            <Eye size={22} strokeWidth={1.75} aria-hidden="true" />
          </span>
          <h1 className="mt-5 text-2xl">Reporting is for residents</h1>
          <p className="mt-3 leading-relaxed text-ink-2">
            Your account is in diaspora mode. You can watch and share issues,
            but only residents of an LGA can report problems there. If you now
            live in Nigeria, turn off diaspora mode in your account.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              onClick={() => router.push('/explore')}
              className="button button-primary"
            >
              Browse public reports
            </button>
            <button
              onClick={() => router.push('/profile')}
              className="button button-secondary"
            >
              Account settings
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (step === 'success') {
    return (
      <div className="app-content">
        <div className="panel mx-auto max-w-xl overflow-hidden">
          <div
            className={`px-8 py-8 text-center ${queuedOffline || heldReason ? 'bg-[var(--warning-bg)]' : 'bg-brand-tint'}`}
          >
            <span
              className={`mx-auto grid h-12 w-12 place-items-center rounded-full text-white ${queuedOffline || heldReason ? 'bg-[var(--st-resolved-dot)]' : 'bg-brand'}`}
            >
              {queuedOffline ? (
                <CloudOff size={22} aria-hidden="true" />
              ) : heldReason ? (
                <Clock size={22} aria-hidden="true" />
              ) : (
                <Check size={24} aria-hidden="true" />
              )}
            </span>
            <h1 className="mt-4 text-2xl">
              {queuedOffline
                ? 'Saved on this device'
                : heldReason
                  ? 'Submitted for review'
                  : 'Your report has been recorded'}
            </h1>
          </div>
          <div className="p-8">
            {heldReason && !queuedOffline ? (
              <>
                <p className="leading-relaxed text-ink-2">
                  Your report is saved but not public yet. Residents can only
                  report issues in the local government area on their account,
                  and we could not confirm this one is in yours.
                </p>
                <p className="callout callout-warning mt-4 text-[14.5px]">
                  {heldReason}
                </p>
                <p className="mt-4 leading-relaxed text-ink-2">
                  You’ll get a notification when a moderator publishes it or
                  explains why not. Only you can see it until then.
                </p>
              </>
            ) : (
              <p className="leading-relaxed text-ink-2">
                {queuedOffline
                  ? 'You’re offline, so your report is saved on this device. It will be sent automatically the next time you’re connected. Keep this tab open and stay signed in. Failed reports stay available to retry.'
                  : 'It is now part of the public record for your LGA. As more residents back it, it gains visibility. At 50 reports it is flagged high priority for the responsible agency.'}
              </p>
            )}
            {!queuedOffline && !heldReason && (
              <ol className="mt-6 space-y-3 border-t border-line pt-5 text-[14.5px] text-ink-2">
                <li className="flex gap-3">
                  <span className="mono text-ink-3">01</span> Share the issue
                  with neighbours who live with it.
                </li>
                <li className="flex gap-3">
                  <span className="mono text-ink-3">02</span> We’ll notify you
                  when it is escalated or an agency responds.
                </li>
                <li className="flex gap-3">
                  <span className="mono text-ink-3">03</span> If it’s marked
                  fixed, you’ll be asked to confirm.
                </li>
              </ol>
            )}
            <div className="mt-7 flex flex-wrap gap-3">
              {!queuedOffline && createdIssueId && (
                <button
                  onClick={() => router.push(`/issues/${createdIssueId}`)}
                  className="button button-primary"
                >
                  View the issue
                </button>
              )}
              <button
                onClick={() => router.push('/dashboard')}
                className="button button-secondary"
              >
                Back to overview
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  const current = step as (typeof STEP_ORDER)[number]

  return (
    <div className="app-content">
      <div className="mb-6">
        <button
          type="button"
          onClick={goBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 underline underline-offset-4 hover:text-ink"
        >
          <ArrowLeft size={15} aria-hidden="true" />
          {step === 'category' ? 'Cancel' : 'Back'}
        </button>
        <p className="eyebrow mt-5">Report an issue</p>
        <h1 className="mt-1.5 text-[clamp(24px,2.6vw,30px)]">
          {STEP_TITLES[current]}
        </h1>
      </div>

      {/* Stepper */}
      <ol
        className="mb-7 grid grid-cols-5 gap-2"
        aria-label={`Step ${stepIndex + 1} of 5`}
      >
        {STEP_ORDER.map((key, i) => {
          const state =
            i < stepIndex ? 'done' : i === stepIndex ? 'current' : 'todo'
          return (
            <li
              key={key}
              aria-current={state === 'current' ? 'step' : undefined}
            >
              <span
                className={`block h-1 rounded-full ${state === 'todo' ? 'bg-canvas-2' : 'bg-brand'}`}
                aria-hidden="true"
              />
              <span
                className={`mt-2 flex items-center gap-1.5 text-[13px] ${state === 'current' ? 'font-semibold text-ink' : state === 'done' ? 'text-ink-2' : 'text-ink-3'}`}
              >
                <span className="mono hidden sm:inline">{i + 1}.</span>
                {STEP_LABELS[key]}
                {state === 'done' && (
                  <Check
                    size={13}
                    className="text-brand"
                    aria-label="complete"
                  />
                )}
              </span>
            </li>
          )
        })}
      </ol>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0">
          {draftMessage && (
            <p role="status" className="mb-4 flex items-center gap-2 text-[13.5px] text-ink-3">
              <Save size={14} aria-hidden="true" /> {draftMessage}
            </p>
          )}

          <div className="panel">
            <div className="panel-body sm:p-7">
              {/* Step 1: Category */}
              {step === 'category' && (
                <fieldset>
                  <legend className="text-ink-2">
                    Choose the category that best fits. This helps identify the
                    responsible authority.
                  </legend>
                  <div className="mt-5 grid gap-3 sm:grid-cols-2">
                    {CATEGORIES.map((cat) => {
                      const selected = form.category_slug === cat.slug
                      return (
                        <button
                          key={cat.slug}
                          type="button"
                          onClick={() => selectCategory(cat)}
                          aria-pressed={selected}
                          className={`flex items-start gap-3 rounded-[6px] border p-4 text-left transition-colors ${
                            selected
                              ? 'border-brand bg-brand-tint ring-1 ring-brand'
                              : 'border-line-strong bg-white hover:border-ink-3 hover:bg-canvas'
                          }`}
                        >
                          <CategoryIcon slug={cat.slug} tile size={18} />
                          <span>
                            <span className="block font-semibold text-ink">
                              {cat.name}
                            </span>
                            <span className="mt-0.5 block text-[13.5px] leading-snug text-ink-2">
                              {cat.description}
                            </span>
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </fieldset>
              )}

              {/* Step 2: Details */}
              {step === 'details' && (
                <div className="space-y-6">
                  <p className="flex items-center gap-2 text-[14px] text-ink-2">
                    <CategoryIcon slug={form.category_slug} size={16} />
                    {form.category_name}
                    <button
                      type="button"
                      onClick={() => setStep('category')}
                      className="prose-link ml-1 text-[13.5px]"
                    >
                      Change
                    </button>
                  </p>
                  <div
                    className="field"
                    data-invalid={errors.title ? 'true' : undefined}
                  >
                    <label htmlFor="report-title" className="field-label">
                      Give the issue a short title
                    </label>
                    <span id="title-hint" className="field-hint">
                      Name the problem and the place, so neighbours can
                      recognise it.
                    </span>
                    {errors.title && (
                      <span className="field-error">{errors.title}</span>
                    )}
                    <input
                      id="report-title"
                      type="text"
                      aria-describedby="title-hint"
                      aria-invalid={!!errors.title}
                      placeholder="e.g. Collapsed culvert on Old Ife Road"
                      className="input"
                      value={form.title}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, title: e.target.value }))
                      }
                    />
                  </div>
                  <div
                    className="field"
                    data-invalid={errors.description ? 'true' : undefined}
                  >
                    <label htmlFor="report-description" className="field-label">
                      What is the problem?
                    </label>
                    <span id="desc-hint" className="field-hint">
                      Say what is wrong, how long it has been happening, and who
                      it affects. At least 20 characters.
                    </span>
                    {errors.description && (
                      <span className="field-error">{errors.description}</span>
                    )}
                    <textarea
                      id="report-description"
                      rows={6}
                      aria-describedby="desc-hint desc-count"
                      aria-invalid={!!errors.description}
                      placeholder="e.g. The culvert collapsed during the June rains. Cars now drive through the market to get around it, and children crossing to school are at risk."
                      className="textarea"
                      value={form.description}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, description: e.target.value }))
                      }
                    />
                    <span id="desc-count" className="mono text-[12.5px] text-ink-3">
                      {form.description.length} characters
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (validateDetails()) setStep('location')
                    }}
                    className="button button-primary"
                  >
                    Continue
                  </button>
                </div>
              )}

              {/* Step 3: Location */}
              {step === 'location' && (
                <div className="space-y-6">
                  <p className="text-ink-2">
                    Precise locations help agencies find the problem. You can
                    only report issues in{' '}
                    {homeArea ? (
                      <strong className="text-ink">{homeArea}</strong>
                    ) : (
                      'your registered LGA'
                    )}
                    , the area on your account. Reports that point somewhere
                    else are refused or held for a moderator to check.
                  </p>
                  <div>
                    <button
                      type="button"
                      onClick={detectLocation}
                      disabled={locating}
                      className="button button-secondary"
                    >
                      {locating ? (
                        <Loader2 size={17} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <LocateFixed size={17} aria-hidden="true" />
                      )}
                      {locating
                        ? 'Finding your location…'
                        : form.lat
                          ? 'Update my location'
                          : 'Use my current location'}
                    </button>
                    {form.lat && (
                      <p className="alert-success mt-3 flex items-center gap-2">
                        <MapPin size={15} aria-hidden="true" />
                        Location captured:{' '}
                        <span className="mono">
                          {form.lat.toFixed(5)}, {form.lng?.toFixed(5)}
                        </span>
                      </p>
                    )}
                  </div>
                  <div className="field">
                    <label htmlFor="report-address" className="field-label">
                      Street address or nearest landmark{' '}
                      <span className="field-optional">(optional)</span>
                    </label>
                    <span className="field-hint">
                      Don’t include a private home address.
                    </span>
                    <input
                      id="report-address"
                      type="text"
                      placeholder="e.g. Beside Oja Oba market gate"
                      className="input"
                      value={form.address}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, address: e.target.value }))
                      }
                    />
                  </div>
                  <div className="field">
                    <label htmlFor="report-community" className="field-label">
                      Community or ward{' '}
                      <span className="field-optional">(optional)</span>
                    </label>
                    <input
                      id="report-community"
                      type="text"
                      placeholder="e.g. Agbara, Ward 3"
                      className="input max-w-md"
                      value={form.community}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, community: e.target.value }))
                      }
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setStep('photos')}
                    className="button button-primary"
                  >
                    Continue
                  </button>
                </div>
              )}

              {/* Step 4: Photos */}
              {step === 'photos' && (
                <div className="space-y-6">
                  <p className="text-ink-2">
                    Up to 3 photos. We shrink them and remove location
                    metadata before upload. Photos are public, so avoid faces,
                    number plates and private documents.
                  </p>
                  {form.photo_urls.length < 3 && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploading}
                      className="flex w-full flex-col items-center justify-center gap-2 rounded-[6px] border-2 border-dashed border-line-strong bg-canvas py-10 text-ink-2 transition-colors hover:border-brand hover:text-brand disabled:opacity-60"
                    >
                      {uploading ? (
                        <Loader2 size={24} className="animate-spin" aria-hidden="true" />
                      ) : (
                        <Camera size={24} strokeWidth={1.75} aria-hidden="true" />
                      )}
                      <span className="font-semibold">
                        {uploading ? 'Uploading…' : 'Choose photos'}
                      </span>
                      <span className="mono text-[12.5px] text-ink-3">
                        {form.photo_urls.length} of 3 added · JPEG, PNG or WebP
                      </span>
                    </button>
                  )}
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    className="hidden"
                    onChange={handlePhotoSelect}
                  />
                  {form.photo_urls.length > 0 && (
                    <div className="grid grid-cols-3 gap-3">
                      {form.photo_urls.map((url, i) => (
                        <div
                          key={url}
                          className="relative aspect-square overflow-hidden rounded-[4px] border border-line"
                        >
                          <Image
                            unoptimized
                            width={400}
                            height={400}
                            src={url}
                            alt={`Photo ${i + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            aria-label={`Remove photo ${i + 1}`}
                            onClick={() => removePhoto(url)}
                            className="absolute right-1.5 top-1.5 grid h-8 w-8 place-items-center rounded-[4px] bg-ink/75 text-white hover:bg-ink"
                          >
                            <X size={15} aria-hidden="true" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {errors.photos && (
                    <p role="alert" className="alert-error">
                      {errors.photos}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      type="button"
                      onClick={goToSimilar}
                      disabled={loadingSimilar || uploading}
                      className="button button-primary"
                    >
                      {loadingSimilar
                        ? 'Checking for similar issues…'
                        : 'Continue'}
                    </button>
                    {!loadingSimilar &&
                      !uploading &&
                      form.photo_urls.length === 0 && (
                        <button
                          type="button"
                          onClick={goToSimilar}
                          className="prose-link text-[15px]"
                        >
                          Skip, continue without photos
                        </button>
                      )}
                  </div>
                </div>
              )}

              {/* Step 5: Similar issues / Review */}
              {step === 'similar' && (
                <div>
                  {similarIssues.length > 0 ? (
                    <>
                      <p className="text-ink-2">
                        We found {similarIssues.length} open issue
                        {similarIssues.length > 1 ? 's' : ''} in your LGA in the
                        same category. If one matches, back it instead. One
                        issue with many residents behind it carries more weight.
                      </p>
                      <ul className="mt-5 space-y-3">
                        {similarIssues.map((issue) => (
                          <li
                            key={issue.id}
                            className="rounded-[6px] border border-line p-4"
                          >
                            <div className="flex items-start justify-between gap-3">
                              <p className="font-semibold leading-snug text-ink">
                                {issue.title}
                              </p>
                              <span className="mono shrink-0 text-[12.5px] text-ink-2">
                                {issue.report_count} report
                                {issue.report_count === 1 ? '' : 's'}
                              </span>
                            </div>
                            <p className="mt-1 line-clamp-2 text-[14px] text-ink-2">
                              {issue.description}
                            </p>
                            <button
                              type="button"
                              onClick={() => joinIssue(issue.id)}
                              disabled={submitting}
                              className="button button-primary button-sm mt-3"
                            >
                              {submitting
                                ? 'Adding your report…'
                                : 'This is my issue — back it'}
                            </button>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-6 border-t border-line pt-5">
                        <button
                          type="button"
                          onClick={submitNewIssue}
                          disabled={submitting}
                          className="button button-secondary"
                        >
                          None of these — submit a new issue
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="text-ink-2">
                        No similar open issues were found in your LGA. Check
                        your report before submitting. It will be screened by
                        moderation and then published.
                      </p>
                      <dl className="mt-5 divide-y divide-line rounded-[6px] border border-line text-[14.5px]">
                        {[
                          {
                            k: 'Category',
                            v: (
                              <span className="flex items-center gap-1.5">
                                <CategoryIcon slug={form.category_slug} size={15} />
                                {form.category_name}
                              </span>
                            ),
                            to: 'category' as const,
                          },
                          { k: 'Title', v: form.title, to: 'details' as const },
                          {
                            k: 'Description',
                            v: (
                              <span className="line-clamp-3 whitespace-pre-wrap">
                                {form.description}
                              </span>
                            ),
                            to: 'details' as const,
                          },
                          {
                            k: 'Location',
                            v:
                              [form.address, form.community]
                                .filter(Boolean)
                                .join(' · ') ||
                              (form.lat ? 'GPS location captured' : 'Your registered LGA'),
                            to: 'location' as const,
                          },
                          {
                            k: 'Photos',
                            v: form.photo_urls.length ? (
                              <span className="flex gap-2">
                                {form.photo_urls.map((url, i) => (
                                  <Image
                                    unoptimized
                                    width={56}
                                    height={56}
                                    key={url}
                                    src={url}
                                    alt={`Photo ${i + 1}`}
                                    className="h-14 w-14 rounded-[4px] object-cover"
                                  />
                                ))}
                              </span>
                            ) : (
                              'None'
                            ),
                            to: 'photos' as const,
                          },
                        ].map((row) => (
                          <div
                            key={row.k}
                            className="grid gap-1 px-4 py-3 sm:grid-cols-[130px_1fr_auto] sm:gap-4"
                          >
                            <dt className="text-ink-3">{row.k}</dt>
                            <dd className="min-w-0 text-ink">{row.v}</dd>
                            <dd>
                              <button
                                type="button"
                                onClick={() => setStep(row.to)}
                                className="prose-link text-[13.5px]"
                              >
                                Change
                                <span className="sr-only"> {row.k.toLowerCase()}</span>
                              </button>
                            </dd>
                          </div>
                        ))}
                      </dl>
                      <button
                        type="button"
                        onClick={submitNewIssue}
                        disabled={submitting}
                        className="button button-primary mt-6"
                      >
                        {submitting ? 'Submitting…' : 'Submit report'}
                      </button>
                    </>
                  )}
                  {submitError && (
                    <p role="alert" className="alert-error mt-4">
                      {submitError}
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Guidance */}
        <aside className="space-y-4 lg:sticky lg:top-24">
          <section className="callout callout-warning text-[14px]">
            <p className="font-semibold text-ink">Not for emergencies</p>
            <p className="mt-1">
              If anyone is in immediate danger, call <strong>112</strong>.
              Grassruts is a public record, not an emergency service.
            </p>
          </section>
          <section className="panel" aria-labelledby="tips-heading">
            <div className="panel-header">
              <h2 id="tips-heading">A good report</h2>
            </div>
            <ul className="panel-body space-y-3">
              {[
                'Names the road, landmark or facility',
                'Says how long the problem has existed',
                'Says who is affected, e.g. pupils or traders',
                'Shows the problem without faces or private details',
              ].map((tip) => (
                <li
                  key={tip}
                  className="flex gap-2.5 text-[14px] leading-relaxed text-ink-2"
                >
                  <Check
                    size={16}
                    className="mt-0.5 shrink-0 text-brand"
                    aria-hidden="true"
                  />
                  {tip}
                </li>
              ))}
            </ul>
          </section>
          <section className="panel" aria-labelledby="after-heading">
            <div className="panel-header">
              <h2 id="after-heading">What happens next</h2>
            </div>
            <ol className="panel-body space-y-3 text-[14px] leading-relaxed text-ink-2">
              <li className="flex gap-3">
                <span className="mono text-ink-3">01</span>
                Moderation checks it is a shared community issue in your LGA.
                If the location is unclear, a person checks it before it goes
                public.
              </li>
              <li className="flex gap-3">
                <span className="mono text-ink-3">02</span>
                Neighbours in your LGA can back it. At 50 it’s flagged high
                priority.
              </li>
              <li className="flex gap-3">
                <span className="mono text-ink-3">03</span>
                Agency updates and verification appear on its public timeline.
              </li>
            </ol>
          </section>
        </aside>
      </div>
    </div>
  )
}
