'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { ThumbsUp, ThumbsDown } from 'lucide-react'

interface Props {
  issueId: string
  userVote: boolean | null   // true = confirmed, false = denied, null = not voted
  confirmedCount: number
  deniedCount: number
  totalReporters: number
}

export default function ResolutionVote({
  issueId, userVote, confirmedCount, deniedCount, totalReporters,
}: Props) {
  const router = useRouter()
  const [vote, setVote] = useState<boolean | null>(userVote)
  const [confirmed, setConfirmed] = useState(confirmedCount)
  const [denied, setDenied] = useState(deniedCount)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const needed = Math.ceil(totalReporters * 0.5)
  const confirmPercent = totalReporters > 0 ? Math.round((confirmed / totalReporters) * 100) : 0

  const castVote = async (isResolved: boolean) => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/issues/${issueId}/confirm`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ is_resolved: isResolved }),
      })
      const json = await res.json()
      if (!res.ok) { setError(json.error ?? 'Failed to submit vote'); setLoading(false); return }

      // Optimistically update counts
      if (vote === null) {
        if (isResolved) setConfirmed(c => c + 1)
        else setDenied(d => d + 1)
      } else if (vote !== isResolved) {
        if (isResolved) { setConfirmed(c => c + 1); setDenied(d => d - 1) }
        else { setDenied(d => d + 1); setConfirmed(c => c - 1) }
      }

      setVote(isResolved)
      router.refresh()
    } catch {
      setError('Network error. Try again.')
    }
    setLoading(false)
  }

  return (
    <section
      className="panel overflow-hidden border-[var(--st-resolved-line)]"
      aria-labelledby="verify-heading"
    >
      <div className="border-b border-[var(--st-resolved-line)] bg-[var(--st-resolved-bg)] px-5 py-4">
        <h2 id="verify-heading" className="text-[17px]">
          Is this actually fixed?
        </h2>
        <p className="mt-1 text-[14.5px] leading-relaxed text-ink-2">
          The responsible agency has marked this issue resolved. As one of its
          reporters, your answer decides whether it is verified. It needs{' '}
          <strong className="text-ink">{needed}</strong> of {totalReporters}{' '}
          reporters to agree.
        </p>
      </div>
      <div className="panel-body">
        <dl className="grid grid-cols-3 divide-x divide-line rounded-[4px] border border-line text-center">
          {[
            { label: 'Confirmed fixed', value: confirmed, color: 'var(--st-verified-fg)' },
            { label: 'Still a problem', value: denied, color: 'var(--st-high-fg)' },
            { label: 'Needed to verify', value: needed, color: 'var(--ink)' },
          ].map((s) => (
            <div key={s.label} className="px-2 py-3">
              <dd
                className="text-[22px] font-semibold tabular"
                style={{ color: s.color }}
              >
                {s.value}
              </dd>
              <dt className="mt-0.5 text-[12.5px] text-ink-3">{s.label}</dt>
            </div>
          ))}
        </dl>
        <div className="meter mt-4" aria-hidden="true">
          <span
            style={{
              width: `${Math.min(confirmPercent, 100)}%`,
              background: 'var(--st-verified-dot)',
            }}
          />
        </div>
        <div className="mt-5 grid gap-2 sm:grid-cols-2">
          <button
            onClick={() => castVote(true)}
            disabled={loading}
            aria-pressed={vote === true}
            className={`button ${vote === true ? 'button-primary' : 'button-secondary'}`}
          >
            <ThumbsUp size={16} aria-hidden="true" />
            Yes, it’s fixed
          </button>
          <button
            onClick={() => castVote(false)}
            disabled={loading}
            aria-pressed={vote === false}
            className={`button ${vote === false ? 'bg-[var(--error)] text-white' : 'button-secondary'}`}
          >
            <ThumbsDown size={16} aria-hidden="true" />
            No, still a problem
          </button>
        </div>
        {error && (
          <p role="alert" className="alert-error mt-3">
            {error}
          </p>
        )}
      </div>
    </section>
  )
}
