'use client'
import Link from '@/components/ui/Link'
import { CheckCircle2 } from 'lucide-react'
import type { FormState } from '@/app/admin/actions'
import { AreaChecklist, CategoryChecklist } from './CoverageChecklist'
import FormMessage, { FieldError } from './FormMessage'
import OneTimeLink from './OneTimeLink'
import { useFormAction } from './useFormAction'

interface Props {
  mode: 'create' | 'edit'
  action: (prev: FormState, form: FormData) => Promise<FormState>
  states: { id: number; name: string; lgas: { id: number; name: string }[] }[]
  categories: { id: number; name: string }[]
  initial?: {
    name: string
    sector: string | null
    contact_email: string | null
    contact_phone: string | null
    notes: string | null
    covers_all_areas: boolean
    covers_all_categories: boolean
    lgaIds: number[]
    categoryIds: number[]
  }
}

function TextField({
  name,
  label,
  hint,
  error,
  defaultValue,
  type = 'text',
  required,
  optional,
  autoComplete = 'off',
}: {
  name: string
  label: string
  hint?: string
  error?: string
  defaultValue?: string | null
  type?: string
  required?: boolean
  optional?: boolean
  autoComplete?: string
}) {
  return (
    <div className="field" data-invalid={error ? 'true' : undefined}>
      <label htmlFor={name} className="field-label">
        {label} {optional && <span className="field-optional">(optional)</span>}
      </label>
      {hint && (
        <p id={`${name}-hint`} className="field-hint">
          {hint}
        </p>
      )}
      <FieldError message={error} />
      <input
        id={name}
        name={name}
        type={type}
        required={required}
        defaultValue={defaultValue ?? ''}
        autoComplete={autoComplete}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={hint ? `${name}-hint` : undefined}
        className="input"
      />
    </div>
  )
}

export default function AgencyForm({
  mode,
  action,
  states,
  categories,
  initial,
}: Props) {
  const { state, pending, onSubmit } = useFormAction(action)
  const errors = state?.fieldErrors ?? {}

  if (mode === 'create' && state?.ok && state.agencyId)
    return (
      <section className="panel">
        <div className="panel-body">
          <p className="flex items-center gap-2 text-lg font-semibold text-ink">
            <CheckCircle2 size={22} className="text-brand" aria-hidden="true" />
            {state.message}
          </p>
          {state.invite ? (
            <OneTimeLink email={state.invite.email} link={state.invite.link} />
          ) : (
            <p className="mt-2 text-ink-2">
              Add staff accounts from the agency’s page when you are ready.
            </p>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              href={`/admin/agencies/${state.agencyId}`}
              className="button button-primary"
            >
              Open agency
            </Link>
            <Link href="/admin/agencies" className="button button-secondary">
              Back to agencies
            </Link>
          </div>
        </div>
      </section>
    )

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-6">
      <section className="panel" aria-labelledby="details-heading">
        <div className="panel-header">
          <h2 id="details-heading">Agency details</h2>
        </div>
        <div className="panel-body grid gap-5 md:grid-cols-2">
          <div className="md:col-span-2">
            <TextField
              name="name"
              label="Agency name"
              hint="As residents would recognise it, e.g. Oyo State Water Corporation."
              error={errors.name}
              defaultValue={initial?.name}
              required
            />
          </div>
          <TextField
            name="sector"
            label="Sector or department"
            optional
            error={errors.sector}
            defaultValue={initial?.sector}
          />
          <TextField
            name="contact_email"
            label="Public contact email"
            type="email"
            optional
            error={errors.contact_email}
            defaultValue={initial?.contact_email}
          />
          <TextField
            name="contact_phone"
            label="Contact phone"
            type="tel"
            optional
            error={errors.contact_phone}
            defaultValue={initial?.contact_phone}
          />
          <div className="field md:col-span-2" data-invalid={errors.notes ? 'true' : undefined}>
            <label htmlFor="notes" className="field-label">
              Internal notes <span className="field-optional">(optional)</span>
            </label>
            <p className="field-hint">Only admins see this.</p>
            <FieldError message={errors.notes} />
            <textarea
              id="notes"
              name="notes"
              rows={3}
              defaultValue={initial?.notes ?? ''}
              className="textarea"
            />
          </div>
        </div>
      </section>

      <section className="panel" aria-labelledby="coverage-heading">
        <div className="panel-header">
          <h2 id="coverage-heading">Coverage</h2>
        </div>
        <div className="panel-body space-y-8">
          <AreaChecklist
            states={states}
            initialAllAreas={initial?.covers_all_areas ?? false}
            initialLgaIds={initial?.lgaIds ?? []}
            error={errors.areas}
          />
          <CategoryChecklist
            categories={categories}
            initialAll={initial?.covers_all_categories ?? true}
            initialIds={initial?.categoryIds ?? []}
            error={errors.categories}
          />
        </div>
      </section>

      {mode === 'create' && (
        <section className="panel" aria-labelledby="staff-heading">
          <div className="panel-header">
            <h2 id="staff-heading">First staff account</h2>
            <span className="text-[12.5px] text-ink-3">Optional</span>
          </div>
          <div className="panel-body">
            <p className="mb-4 max-w-2xl text-[14.5px] text-ink-2">
              You will get a one-time link to send them. They use it to set a
              password, then sign in at /government. You can add more staff
              later.
            </p>
            <div className="grid gap-5 md:grid-cols-3">
              <TextField
                name="staff_name"
                label="Full name"
                error={errors.staff_name}
              />
              <TextField
                name="staff_email"
                label="Work email"
                type="email"
                error={errors.staff_email}
              />
              <TextField
                name="staff_role"
                label="Role"
                optional
                error={errors.staff_role}
              />
            </div>
          </div>
        </section>
      )}

      <div className="sticky bottom-0 z-10 -mx-1 flex flex-wrap items-center gap-4 border-t border-line bg-canvas/95 px-1 py-4 backdrop-blur">
        <button type="submit" className="button button-primary" disabled={pending}>
          {pending
            ? 'Saving…'
            : mode === 'create'
              ? 'Onboard agency'
              : 'Save changes'}
        </button>
        <FormMessage state={state} />
      </div>
    </form>
  )
}
