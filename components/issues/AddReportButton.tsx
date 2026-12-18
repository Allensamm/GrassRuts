'use client'

import Link from '@/components/ui/Link'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Eye, Plus } from 'lucide-react'

interface Props {
  signedIn?: boolean
  issueId: string
  userHasReported: boolean
  isResolved: boolean
  isDisaspora?: boolean
}

export default function AddReportButton({
  issueId,
  userHasReported,
  isResolved,
  isDisaspora,
  signedIn = true,
}: Props) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(userHasReported)

  if (!signedIn)
    return (
      <div>
        <Link href="/login" className="button button-primary button-block">
          Sign in to back this issue
        </Link>
        <p className="mt-2 text-center text-[13px] text-ink-3">
          Only residents of this LGA can add support.
        </p>
      </div>
    )
  if (isDisaspora) {
    return (
      <p className="callout callout-info flex gap-2 text-[14px]">
        <Eye size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
        Diaspora accounts can watch and share issues, but only residents can
        add reports.
      </p>
    )
  }

  if (isResolved) {
    return (
      <p className="callout callout-neutral text-[14px]">
        This issue is in the resolution process, so new reports are closed. See
        the timeline for verification.
      </p>
    )
  }

  if (done) {
    return (
      <p className="alert-success flex items-center gap-2 font-semibold">
        <CheckCircle2 size={17} aria-hidden="true" />
        You’ve backed this issue
      </p>
    )
  }

  const handleReport = async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/issues/${issueId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error ?? 'Failed to add report')
        setLoading(false)
        return
      }
      setDone(true)
      router.refresh()
    } catch {
      setError('Network error. Try again.')
      setLoading(false)
    }
  }

  return (
    <div>
      <button
        onClick={handleReport}
        disabled={loading}
        className="button button-primary button-block"
      >
        {!loading && <Plus size={17} aria-hidden="true" />}
        {loading ? 'Adding your report…' : 'I have this problem too'}
      </button>
      <p className="mt-2 text-center text-[13px] text-ink-3">
        Adds your support. Your name is not shown.
      </p>
      {error && (
        <p role="alert" className="alert-error mt-3">
          {error}
        </p>
      )}
    </div>
  )
}
