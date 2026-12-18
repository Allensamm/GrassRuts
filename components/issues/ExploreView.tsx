'use client'

import type { IssueListItem } from '@/types'
import IssueTable from './IssueTable'
import IssueMapDynamic from '@/components/map/IssueMapDynamic'
import type { IssueMapItem } from '@/components/map/IssueMapDynamic'

interface Props {
  issues: (IssueListItem & {
    lga?: { name: string; state?: { name: string } | null } | null
  })[]
  mapIssues: IssueMapItem[]
  isMapView: boolean
}

export default function ExploreView({ issues, mapIssues, isMapView }: Props) {
  if (isMapView) {
    return <IssueMapDynamic issues={mapIssues} fitToIssues />
  }

  return (
    <div className="panel overflow-hidden">
      <IssueTable
        issues={issues}
        showState
        emptyMessage="No reports match these filters"
        emptyHint="Try removing a filter or searching for a different word."
      />
    </div>
  )
}
