import dynamic from 'next/dynamic'
import type { IssueMapItem } from './IssueMap'

const IssueMap = dynamic(() => import('./IssueMap'), {
  ssr: false,
  loading: () => (
    <div
      className="panel shimmer flex h-[min(640px,calc(100vh-220px))] min-h-[380px] w-full items-center justify-center"
      aria-busy="true"
    >
      <p className="text-sm text-ink-2">Loading map…</p>
    </div>
  ),
})

export type { IssueMapItem }
export default IssueMap
