'use client'

import { useState } from 'react'
import { Share2, Check } from 'lucide-react'

interface Props {
  title: string
  reportCount: number
  lgaName: string
}

export default function ShareButton({ title, reportCount, lgaName }: Props) {
  const [copied, setCopied] = useState(false)

  const share = async () => {
    const url = window.location.href
    const text = `${reportCount} people in ${lgaName} are reporting: "${title}"`

    if (navigator.share) {
      try {
        await navigator.share({ title, text, url })
        return
      } catch {}
    }

    // Fallback: copy to clipboard
    await navigator.clipboard.writeText(`${text}\n${url}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      onClick={share}
      className="button button-secondary button-sm"
    >
      {copied ? (
        <Check size={15} className="text-brand" aria-hidden="true" />
      ) : (
        <Share2 size={15} aria-hidden="true" />
      )}
      <span aria-live="polite">{copied ? 'Link copied' : 'Share'}</span>
    </button>
  )
}
