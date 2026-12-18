import { CheckCircle2, CircleAlert } from 'lucide-react'
import type { FormState } from '@/app/admin/actions'

export default function FormMessage({ state }: { state: FormState }) {
  if (!state?.message) return null
  return (
    <p
      role={state.ok ? 'status' : 'alert'}
      className={`flex items-start gap-2 text-[14px] ${state.ok ? 'text-brand' : 'text-error'}`}
    >
      {state.ok ? (
        <CheckCircle2 size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      ) : (
        <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
      )}
      <span className="font-medium">{state.message}</span>
    </p>
  )
}

export function FieldError({ message }: { message?: string }) {
  if (!message) return null
  return <p className="field-error">{message}</p>
}
