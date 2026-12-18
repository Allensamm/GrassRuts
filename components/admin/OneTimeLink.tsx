'use client'
import { useState } from 'react'
import { Check, Copy, KeyRound } from 'lucide-react'

export default function OneTimeLink({
  email,
  link,
}: {
  email: string
  link: string
}) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="callout callout-warning mt-4">
      <p className="flex items-center gap-2 font-semibold text-ink">
        <KeyRound size={16} aria-hidden="true" /> One-time sign-in link for{' '}
        {email}
      </p>
      <p className="mt-1 text-[14px] text-ink-2">
        Send this only to {email}, through a channel you trust. It lets them set
        a password once and expires after a short time (one hour by default).
        Grassruts does not store it; create a new one if it is lost.
      </p>
      <div className="mt-3 flex gap-2">
        <input
          readOnly
          value={link}
          aria-label={`Sign-in link for ${email}`}
          className="input mono min-w-0 flex-1 text-[13px]"
          onFocus={(e) => e.currentTarget.select()}
        />
        <button
          type="button"
          className="button button-secondary button-sm shrink-0"
          onClick={async () => {
            await navigator.clipboard.writeText(link)
            setCopied(true)
            setTimeout(() => setCopied(false), 2000)
          }}
        >
          {copied ? (
            <Check size={15} aria-hidden="true" />
          ) : (
            <Copy size={15} aria-hidden="true" />
          )}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
    </div>
  )
}
