'use client'

import { useEffect } from 'react'
import { TriangleAlert } from 'lucide-react'

export default function Error({
  error,
  reset,
}: {
  error: Error
  reset: () => void
}) {
  useEffect(() => {
    console.error(error)
  }, [error])

  return (
    <div className="app-content">
      <div className="panel mx-auto max-w-xl p-8">
        <TriangleAlert
          size={26}
          className="text-[var(--st-resolved-dot)]"
          aria-hidden="true"
        />
        <h1 className="mt-4 text-2xl">Something went wrong</h1>
        <p className="mt-2 text-ink-2">
          {error.message || 'An unexpected error occurred.'} Your saved drafts
          are not affected.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button onClick={reset} className="button button-primary">
            Try again
          </button>
          <a href="/dashboard" className="button button-secondary">
            Go to overview
          </a>
        </div>
      </div>
    </div>
  )
}
