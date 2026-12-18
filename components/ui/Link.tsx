'use client'
import NextLink from 'next/link'
import { useSyncExternalStore, type ComponentProps } from 'react'
import { isLiteMode } from '@/lib/client/after-load'

const noSubscription = () => () => {}

/**
 * next/link, without prefetching in data saver mode. Prefetching downloads
 * pages a visitor may never open, which wastes a slow or costly connection.
 * Links still navigate normally. Prefetching is also off until the page has
 * hydrated, then follows the link's own setting (the pattern in Next.js's
 * prefetching guide).
 */
export default function Link({
  prefetch,
  ...props
}: ComponentProps<typeof NextLink>) {
  const lite = useSyncExternalStore(noSubscription, isLiteMode, () => true)
  return <NextLink {...props} prefetch={lite ? false : (prefetch ?? null)} />
}
