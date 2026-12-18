'use client'

import { useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'

interface Props {
  lgaId: number
  lgaName: string
  initialWatching: boolean
}

export default function WatchlistButton({
  lgaId,
  lgaName,
  initialWatching,
}: Props) {
  const [watching, setWatching] = useState(initialWatching)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const toggle = async () => {
    setLoading(true)
    setError('')
    try {
      if (watching) {
        const res = await fetch(`/api/watchlist/${lgaId}`, { method: 'DELETE' })
        if (!res.ok) throw new Error('Failed to unwatch')
        setWatching(false)
      } else {
        const res = await fetch('/api/watchlist', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ lga_id: lgaId }),
        })
        if (!res.ok) throw new Error('Failed to watch')
        setWatching(true)
      }
    } catch {
      setError('Could not update. Try again.')
    }
    setLoading(false)
  }

  return (
    <div className="flex flex-col items-start gap-1">
      <button
        onClick={toggle}
        disabled={loading}
        aria-pressed={watching}
        className={`button button-sm ${watching ? 'button-primary' : 'button-secondary'}`}
      >
        {watching ? (
          <EyeOff size={15} aria-hidden="true" />
        ) : (
          <Eye size={15} aria-hidden="true" />
        )}
        {watching ? `Watching ${lgaName}` : `Watch ${lgaName}`}
      </button>
      {error && (
        <p role="alert" className="text-[13px] font-semibold text-error">
          {error}
        </p>
      )}
    </div>
  )
}
