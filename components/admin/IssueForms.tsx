'use client'
import type { FormState } from '@/app/admin/actions'
import FormMessage, { FieldError } from './FormMessage'
import { useFormAction } from './useFormAction'

type Action = (prev: FormState, form: FormData) => Promise<FormState>

const STATUS_OPTIONS = [
  ['pending', 'Reported (below threshold)'],
  ['high_priority', 'High priority'],
  ['in_review', 'Under review'],
  ['resolved', 'Awaiting verification'],
  ['verified', 'Community verified'],
] as const

export function StatusForm({
  action,
  current,
}: {
  action: Action
  current: string
}) {
  const { state, pending, onSubmit } = useFormAction(action)
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="field">
        <label htmlFor="status" className="field-label">
          Status
        </label>
        <select
          id="status"
          name="status"
          defaultValue={current}
          className="select"
        >
          {STATUS_OPTIONS.map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <div className="field">
        <label htmlFor="status-note" className="field-label">
          Reason <span className="field-optional">(for the audit log)</span>
        </label>
        <FieldError message={state?.fieldErrors?.note} />
        <input id="status-note" name="note" maxLength={500} className="input" />
      </div>
      <button
        type="submit"
        className="button button-secondary button-sm"
        disabled={pending}
      >
        {pending ? 'Saving…' : 'Change status'}
      </button>
      <FormMessage state={state} />
    </form>
  )
}

export function AssignForm({
  action,
  agencies,
  current,
}: {
  action: Action
  agencies: { id: string; name: string; is_active: boolean }[]
  current: string | null
}) {
  const { state, pending, onSubmit } = useFormAction(action)
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="field">
        <label htmlFor="agency_id" className="field-label">
          Assigned agency
        </label>
        <p className="field-hint">
          The chosen agency can see and respond to this issue even if it is
          outside their coverage.
        </p>
        <select
          id="agency_id"
          name="agency_id"
          defaultValue={current ?? ''}
          className="select"
        >
          <option value="">Not assigned</option>
          {agencies.map((a) => (
            <option key={a.id} value={a.id} disabled={!a.is_active}>
              {a.name}
              {a.is_active ? '' : ' (inactive)'}
            </option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        className="button button-secondary button-sm"
        disabled={pending}
      >
        {pending ? 'Saving…' : 'Save assignment'}
      </button>
      <FormMessage state={state} />
    </form>
  )
}

export function ContentForm({
  action,
  initial,
}: {
  action: Action
  initial: {
    title: string
    description: string
    community: string | null
    address: string | null
  }
}) {
  const { state, pending, onSubmit } = useFormAction(action)
  const errors = state?.fieldErrors ?? {}
  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="field" data-invalid={errors.title ? 'true' : undefined}>
        <label htmlFor="title" className="field-label">
          Title
        </label>
        <FieldError message={errors.title} />
        <input
          id="title"
          name="title"
          defaultValue={initial.title}
          maxLength={150}
          className="input"
        />
      </div>
      <div
        className="field"
        data-invalid={errors.description ? 'true' : undefined}
      >
        <label htmlFor="description" className="field-label">
          Description
        </label>
        <FieldError message={errors.description} />
        <textarea
          id="description"
          name="description"
          rows={6}
          maxLength={1000}
          defaultValue={initial.description}
          className="textarea"
        />
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="field">
          <label htmlFor="community" className="field-label">
            Community
          </label>
          <FieldError message={errors.community} />
          <input
            id="community"
            name="community"
            defaultValue={initial.community ?? ''}
            maxLength={150}
            className="input"
          />
        </div>
        <div className="field">
          <label htmlFor="address" className="field-label">
            Address or landmark
          </label>
          <FieldError message={errors.address} />
          <input
            id="address"
            name="address"
            defaultValue={initial.address ?? ''}
            maxLength={300}
            className="input"
          />
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <button
          type="submit"
          className="button button-secondary button-sm"
          disabled={pending}
        >
          {pending ? 'Saving…' : 'Save text'}
        </button>
        <FormMessage state={state} />
      </div>
    </form>
  )
}

export function DeleteIssueForm({
  action,
  reference,
}: {
  action: Action
  reference: string
}) {
  const { state, pending, onSubmit } = useFormAction(action)
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div
        className="field"
        data-invalid={state?.fieldErrors?.confirm ? 'true' : undefined}
      >
        <label htmlFor="confirm-delete" className="field-label">
          Type <span className="mono">{reference}</span> to delete
        </label>
        <FieldError message={state?.fieldErrors?.confirm} />
        <input
          id="confirm-delete"
          name="confirm"
          autoComplete="off"
          className="input mono"
        />
      </div>
      <button
        type="submit"
        className="button button-danger button-sm"
        disabled={pending}
      >
        {pending ? 'Deleting…' : 'Delete issue permanently'}
      </button>
      <FormMessage state={state} />
    </form>
  )
}

export function CategoryRowForm({
  action,
  initial,
  slug,
}: {
  action: Action
  initial: { name: string; government_body: string | null }
  slug: string
}) {
  const { state, pending, onSubmit } = useFormAction(action)
  return (
    <form
      onSubmit={onSubmit}
      className="grid items-start gap-3 md:grid-cols-[220px_1fr_auto]"
    >
      <div className="field">
        <label htmlFor={`name-${slug}`} className="sr-only">
          Name
        </label>
        <FieldError message={state?.fieldErrors?.name} />
        <input
          id={`name-${slug}`}
          name="name"
          defaultValue={initial.name}
          className="input"
        />
      </div>
      <div className="field">
        <label htmlFor={`body-${slug}`} className="sr-only">
          Responsible authority
        </label>
        <FieldError message={state?.fieldErrors?.government_body} />
        <input
          id={`body-${slug}`}
          name="government_body"
          defaultValue={initial.government_body ?? ''}
          className="input"
        />
      </div>
      <div className="flex items-center gap-3 md:min-h-[44px]">
        <button
          type="submit"
          className="button button-secondary button-sm"
          disabled={pending}
        >
          {pending ? 'Saving…' : 'Save'}
        </button>
        <FormMessage state={state} />
      </div>
    </form>
  )
}

/** Publish or reject an issue that moderation held for review. */
export function ReviewForms({
  publishAction,
  rejectAction,
  status,
  suggestedReason,
}: {
  publishAction: Action
  rejectAction: Action
  status: 'held' | 'rejected'
  suggestedReason: string | null
}) {
  const publish = useFormAction(publishAction)
  const reject = useFormAction(rejectAction)
  return (
    <div className="mt-4 grid items-start gap-5 md:grid-cols-2">
      <form onSubmit={publish.onSubmit} className="space-y-3">
        <div className="field">
          <label htmlFor="publish-note" className="field-label">
            Note <span className="field-optional">(for the audit log)</span>
          </label>
          <FieldError message={publish.state?.fieldErrors?.note} />
          <input
            id="publish-note"
            name="note"
            maxLength={500}
            className="input"
            placeholder="How you confirmed the location"
          />
        </div>
        <button
          type="submit"
          className="button button-primary button-sm"
          disabled={publish.pending}
        >
          {publish.pending
            ? 'Publishing…'
            : status === 'held'
              ? 'It is in their area: publish'
              : 'Publish anyway'}
        </button>
        <FormMessage state={publish.state} />
      </form>
      {status === 'held' && (
        <form onSubmit={reject.onSubmit} className="space-y-3">
          <div className="field">
            <label htmlFor="reject-reason" className="field-label">
              Reason the reporter will see
            </label>
            <FieldError message={reject.state?.fieldErrors?.reason} />
            <textarea
              id="reject-reason"
              name="reason"
              rows={3}
              maxLength={500}
              defaultValue={suggestedReason ?? ''}
              className="textarea"
            />
          </div>
          <button
            type="submit"
            className="button button-danger button-sm"
            disabled={reject.pending}
          >
            {reject.pending ? 'Saving…' : 'Reject report'}
          </button>
          <FormMessage state={reject.state} />
        </form>
      )}
    </div>
  )
}

/** Take a published issue off the public record, with a reason. */
export function HideIssueForm({ action }: { action: Action }) {
  const { state, pending, onSubmit } = useFormAction(action)
  return (
    <form onSubmit={onSubmit} className="space-y-3">
      <div className="field">
        <label htmlFor="hide-reason" className="field-label">
          Reason the reporter will see
        </label>
        <FieldError message={state?.fieldErrors?.reason} />
        <textarea
          id="hide-reason"
          name="reason"
          rows={3}
          maxLength={500}
          className="textarea"
          placeholder="e.g. “Ibadan” is in Oyo State, but this account is registered in Gwagwalada, FCT."
        />
      </div>
      <button
        type="submit"
        className="button button-danger button-sm"
        disabled={pending}
      >
        {pending ? 'Saving…' : 'Hide from the public'}
      </button>
      <FormMessage state={state} />
    </form>
  )
}
