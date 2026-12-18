'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'

interface Props {
  issueId: string
  govUserId: string
  currentStatus: string
}

const UPDATE_TYPES = [
  {
    value: 'acknowledged',
    label: 'Acknowledged',
    description: 'We have seen this issue and are looking into it',
  },
  {
    value: 'in_progress',
    label: 'In progress',
    description: 'Work has begun to address this issue',
  },
  {
    value: 'resolved',
    label: 'Resolved',
    description: 'This issue has been fixed',
  },
  {
    value: 'rejected',
    label: 'Rejected',
    description: 'This issue cannot be addressed at this time',
  },
]

export default function GovResponseForm({ issueId, currentStatus }: Props) {
  const router = useRouter()
  const [updateType, setUpdateType] = useState('acknowledged')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)

  if (currentStatus === 'resolved') {
    return (
      <div className="alert-success p-5">
        <p className="font-semibold">
          This issue has been marked as resolved.
        </p>
      </div>
    )
  }

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!message.trim()) {
      setError('Please enter a message.')
      return
    }
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/government/issues/${issueId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ update_type: updateType, message }),
      })
      if (!res.ok) {
        const json = await res.json()
        setError(json.error || 'Failed to submit response.')
        return
      }
      setSuccess(true)
      setMessage('')
      router.refresh()
    } catch {
      setError('Network error.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="panel" aria-labelledby="respond-heading">
      <div className="panel-header">
        <h2 id="respond-heading">Post an official response</h2>
        <span className="text-[12.5px] text-ink-3">Published publicly</span>
      </div>
      <div className="panel-body">
      {success && (
        <div role="status" className="alert-success mb-4">
          Response posted successfully. Citizens have been notified.
        </div>
      )}
      <form onSubmit={onSubmit} className="space-y-5">
        <fieldset>
        <legend className="field-label mb-2">Update type</legend>
        <div className="grid gap-2 sm:grid-cols-2">
          {UPDATE_TYPES.map((type) => (
            <button
              key={type.value}
              type="button"
              onClick={() => setUpdateType(type.value)}
              aria-pressed={updateType === type.value}
              className={`rounded-[6px] border p-3 text-left transition-colors ${
                updateType === type.value
                  ? 'border-brand bg-brand-tint ring-1 ring-brand'
                  : 'border-line-strong hover:border-ink-3'
              }`}
            >
              <p className="text-[15px] font-semibold text-ink">
                {type.label}
              </p>
              <p className="mt-0.5 text-[13px] text-ink-2">{type.description}</p>
            </button>
          ))}
        </div>
        </fieldset>
        <div>
          <label htmlFor="gov-message" className="field-label mb-1 block">
            Message to residents
          </label>
          <p className="field-hint mb-2">
            Shown on the issue’s public timeline with your name and department.
          </p>
          <textarea
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            rows={4}
            id="gov-message"
            placeholder="e.g. A repair crew has been scheduled for the week of 12 May."
            className="textarea"
          />
        </div>
        {error && (
          <div role="alert" className="alert-error">
            {error}
          </div>
        )}
        <button
          type="submit"
          disabled={loading}
          className="button button-primary"
        >
          {loading ? 'Posting…' : 'Post response'}
        </button>
      </form>
      </div>
    </section>
  )
}
