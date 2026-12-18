'use client'
import { KeyRound, UserPlus } from 'lucide-react'
import type { FormState } from '@/app/admin/actions'
import FormMessage, { FieldError } from './FormMessage'
import OneTimeLink from './OneTimeLink'
import { useFormAction } from './useFormAction'

type Action = (prev: FormState, form: FormData) => Promise<FormState>

export function AddStaffForm({ action }: { action: Action }) {
  const { state, pending, onSubmit } = useFormAction(action)
  const errors = state?.fieldErrors ?? {}
  return (
    <div>
      <form
        onSubmit={onSubmit}
        noValidate
        className="grid items-start gap-4 md:grid-cols-[1fr_1fr_0.8fr_auto]"
      >
        {(
          [
            ['staff_name', 'Full name', 'text'],
            ['staff_email', 'Work email', 'email'],
            ['staff_role', 'Role (optional)', 'text'],
          ] as const
        ).map(([name, label, type]) => (
          <div
            key={name}
            className="field"
            data-invalid={errors[name] ? 'true' : undefined}
          >
            <label htmlFor={`add-${name}`} className="field-label">
              {label}
            </label>
            <FieldError message={errors[name]} />
            <input
              id={`add-${name}`}
              name={name}
              type={type}
              autoComplete="off"
              aria-invalid={errors[name] ? 'true' : undefined}
              className="input"
            />
          </div>
        ))}
        <button
          type="submit"
          className="button button-primary md:mt-[30px]"
          disabled={pending}
        >
          <UserPlus size={16} aria-hidden="true" />
          {pending ? 'Creating…' : 'Add staff'}
        </button>
      </form>
      <div className="mt-3">
        <FormMessage state={state?.invite ? null : state} />
      </div>
      {state?.invite && (
        <OneTimeLink email={state.invite.email} link={state.invite.link} />
      )}
    </div>
  )
}

export function StaffLinkButton({
  action,
}: {
  action: () => Promise<FormState>
}) {
  const { state, pending, onSubmit } = useFormAction(action)
  return (
    <div>
      <form onSubmit={onSubmit}>
        <button
          type="submit"
          className="button button-ghost button-sm"
          disabled={pending}
        >
          <KeyRound size={14} aria-hidden="true" />
          {pending ? 'Creating…' : 'Sign-in link'}
        </button>
      </form>
      {state?.invite ? (
        <OneTimeLink email={state.invite.email} link={state.invite.link} />
      ) : (
        <FormMessage state={state} />
      )}
    </div>
  )
}
