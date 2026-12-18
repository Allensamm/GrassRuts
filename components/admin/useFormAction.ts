'use client'
import { startTransition, useActionState, type FormEvent } from 'react'
import type { FormState } from '@/app/admin/actions'

/**
 * useActionState without React's automatic form reset, so a form that fails
 * validation keeps what the admin typed.
 */
export function useFormAction(
  action: (prev: FormState, form: FormData) => Promise<FormState>,
) {
  const [state, dispatch, pending] = useActionState(action, null)
  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    startTransition(() => dispatch(data))
  }
  return { state, pending, onSubmit }
}
