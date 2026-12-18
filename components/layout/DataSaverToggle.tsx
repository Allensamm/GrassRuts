'use client'
import { useSyncExternalStore } from 'react'
import { DATA_SAVER_KEY, isLiteMode } from '@/lib/client/after-load'

const noSubscription = () => () => {}

/**
 * Lets a visitor turn data saver mode on or off, overriding the automatic
 * choice made from their connection. The page reloads so every part of it
 * follows the new setting.
 */
export default function DataSaverToggle() {
  const on = useSyncExternalStore<boolean | null>(
    noSubscription,
    isLiteMode,
    () => null,
  )
  if (on === null) return null

  return (
    <button
      type="button"
      aria-pressed={on}
      className="w-fit text-left underline underline-offset-2 hover:text-ink"
      onClick={() => {
        try {
          localStorage.setItem(DATA_SAVER_KEY, on ? 'off' : 'on')
        } catch {
          return
        }
        window.location.reload()
      }}
    >
      Data saver: {on ? 'on' : 'off'}
      <span className="sr-only">
        {' '}
        (lighter pages for slow or costly connections)
      </span>
    </button>
  )
}
